import { useCallback, useEffect, useRef } from 'react';
import { useStore } from '../store';
import type { Message, ProjectAgentEvent, StreamingAction } from '../lib/types';
import {
  fetchPendingAgentQuestions,
  findResumableAgentSession,
  getLatestAgentSession,
  getLatestTursoSessionId,
  interruptProjectAgent,
  resumeProjectAgent,
  streamProjectAgent,
} from '../lib/projectAgent';
import { saveChatMessages } from '../lib/api';
import { getActionDisplayName } from '../lib/displayName';
import { isAbortError } from '../lib/http';
import { DEFAULT_MODEL_PROFILE } from '../lib/config';

/**
 * Port of `triggerProjectAgentResponse` + the resume effect + `handleStop` from
 * `glovix/components/Chat.tsx`. The reducer below is `applyEvent`, unchanged in
 * behaviour: durable cursors are persisted with every event, tool calls are
 * keyed by `toolCallId || tool`, and action ids keep the
 * `agent_{turso}_{callId}` shape so a replay reconciles with saved actions.
 */
type RunContext = {
  projectId: string;
  controller: AbortController;
  actionByCall: Map<string, string[]>;
  assistantContent: string;
  activeSession: number;
  highestEventId: number;
  errorText: string;
  completed: boolean;
  thinkingStartedAt: number | null;
  tursoSessionId: string;
  afterSession: number;
  replayHistoryOnly: boolean;
  ensureAssistantBubble?: () => void;
};

export function useAgentRun(projectId: string | null) {
  const abortRef = useRef<AbortController | null>(null);
  const resumeKeyRef = useRef<string | null>(null);
  const resumeDoneRef = useRef(false);

  const beginRun = useCallback((controller: AbortController) => {
    abortRef.current = controller;
    const store = useStore.getState();
    store.setIsRunning(true);
    store.setAbortCurrentRun(() => controller.abort());
  }, []);

  const endRun = useCallback((controller?: AbortController) => {
    // A newer run may already own the controller — do not clear its state.
    if (controller && abortRef.current && abortRef.current !== controller) return;
    const store = useStore.getState();
    store.setIsRunning(false);
    store.setAbortCurrentRun(null);
    if (!controller || abortRef.current === controller) abortRef.current = null;
  }, []);

  // Abort in-flight work on unmount so isRunning never sticks.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      const store = useStore.getState();
      if (store.isRunning) {
        store.setIsRunning(false);
        store.setAbortCurrentRun(null);
      }
      abortRef.current = null;
    },
    [],
  );

  const makeApplyEvent = useCallback((ctx: RunContext) => {
    const store = () => useStore.getState();

    const persistCursor = () => {
      const state = store();
      const lastMessage = state.messages[state.messages.length - 1];
      if (lastMessage?.role === 'assistant') {
        if (ctx.activeSession) lastMessage.agentSession = ctx.activeSession;
        if (ctx.highestEventId) lastMessage.agentEventId = ctx.highestEventId;
        if (ctx.tursoSessionId) lastMessage.tursoSessionId = ctx.tursoSessionId;
        state.setMessages([...state.messages]);
      }
    };

    return (event: ProjectAgentEvent) => {
      if (ctx.controller.signal.aborted) return;
      ctx.ensureAssistantBubble?.();

      if (event.tursoSessionId) ctx.tursoSessionId = event.tursoSessionId;
      if (event.session) {
        ctx.activeSession = event.sessionAuthoritative
          ? event.session
          : Math.max(ctx.activeSession, event.session);
      }
      if (event.eventId) ctx.highestEventId = Math.max(ctx.highestEventId, event.eventId);

      const s = store();

      switch (event.type) {
        case 'processing':
          // Syte queue noise — the inline shimmer marker covers this state.
          break;

        case 'thinking': {
          if (!ctx.thinkingStartedAt) {
            ctx.thinkingStartedAt = Date.now();
            if (!ctx.replayHistoryOnly) s.setThinkingStartTime(ctx.thinkingStartedAt);
          }
          if (!ctx.replayHistoryOnly) {
            const chunk = event.text || '';
            s.setCurrentThinking((prev) =>
              event.fromStream && prev && chunk && !chunk.startsWith(prev)
                ? prev + chunk
                : chunk || prev,
            );
            if (event.fromStream && chunk) {
              const last = store().messages[store().messages.length - 1];
              s.updateLastMessage(
                ctx.assistantContent,
                undefined,
                `${last?.thinking || ''}${chunk}`,
              );
            } else {
              s.updateLastMessage(ctx.assistantContent, undefined, chunk);
            }
          }
          break;
        }

        case 'plan': {
          const args =
            typeof event.arguments === 'string'
              ? event.arguments
              : JSON.stringify((event.plan ?? event.arguments) || {});
          s.addAction('update_plan', event.title || 'plan', {
            id: `agent_${ctx.tursoSessionId}_plan_${event.eventId || Date.now()}`,
            eventId: event.eventId,
            toolCallId: event.toolCallId,
            args,
            status: 'done',
            completedAt: Date.now(),
            result: event.text,
          });
          break;
        }

        case 'subagent_started': {
          const args =
            typeof event.arguments === 'string'
              ? event.arguments
              : JSON.stringify(event.arguments || {});
          const actionId = s.addAction('subagent', event.text || event.title || 'Subagent', {
            id: event.subagentTaskId
              ? `agent_${ctx.tursoSessionId}_sub_${event.subagentTaskId}`
              : `agent_${ctx.tursoSessionId}_sub_${event.eventId || Date.now()}`,
            eventId: event.eventId,
            toolCallId: event.subagentTaskId || event.toolCallId,
            args,
            subagentTaskId: event.subagentTaskId,
          });
          s.updateAction(actionId, { status: 'running', args });
          break;
        }

        case 'subagent_scope': {
          const args =
            typeof event.arguments === 'string'
              ? event.arguments
              : JSON.stringify(event.arguments || {});
          if (event.subagentTaskId) {
            s.updateAction(`agent_${ctx.tursoSessionId}_sub_${event.subagentTaskId}`, {
              args,
              status: 'running',
            });
          }
          break;
        }

        case 'subagent_completed':
        case 'subagent_failed': {
          const key = event.subagentTaskId
            ? `agent_${ctx.tursoSessionId}_sub_${event.subagentTaskId}`
            : null;
          if (key) {
            s.updateAction(key, {
              status: event.type === 'subagent_failed' ? 'error' : 'done',
              result: event.text,
              completedAt: Date.now(),
            });
          } else {
            s.addAction('subagent', event.text || 'Subagent', {
              id: `agent_${ctx.tursoSessionId}_sub_${event.eventId || Date.now()}`,
              eventId: event.eventId,
              status: event.type === 'subagent_failed' ? 'error' : 'done',
              completedAt: Date.now(),
              result: event.text,
              args: event.arguments,
              subagentTaskId: event.subagentTaskId,
            });
          }
          break;
        }

        case 'tool_started': {
          const tool = event.tool || event.title || 'Agent tool';
          const key = event.toolCallId || tool;
          const args =
            typeof event.arguments === 'string'
              ? event.arguments
              : JSON.stringify(event.arguments || {});
          const actionId = s.addAction(tool, getActionDisplayName(tool, args), {
            id: event.toolCallId
              ? `agent_${ctx.tursoSessionId}_${event.toolCallId}`
              : `agent_${ctx.tursoSessionId}_${event.eventId || Date.now()}`,
            eventId: event.eventId,
            toolCallId: event.toolCallId,
            args,
          });
          const pending = ctx.actionByCall.get(key) || [];
          if (!pending.includes(actionId)) pending.push(actionId);
          ctx.actionByCall.set(key, pending);
          s.updateAction(actionId, { status: 'running', args });
          break;
        }

        case 'tool_finished': {
          const tool = event.tool || event.title || 'Agent tool';
          const key = event.toolCallId || tool;
          const pending = ctx.actionByCall.get(key) || [];
          let actionId = pending.shift();
          if (pending.length > 0) ctx.actionByCall.set(key, pending);
          else ctx.actionByCall.delete(key);
          const args =
            typeof event.arguments === 'string'
              ? event.arguments
              : JSON.stringify(event.arguments || {});
          if (!actionId) {
            actionId = s.addAction(tool, getActionDisplayName(tool, args) || event.title || '', {
              id: event.toolCallId
                ? `agent_${ctx.tursoSessionId}_${event.toolCallId}`
                : `agent_${ctx.tursoSessionId}_${event.eventId || Date.now()}`,
              eventId: event.eventId,
              toolCallId: event.toolCallId,
              args,
            });
          }
          const existing = store().actions.find((action) => action.id === actionId);
          s.updateAction(actionId, {
            status: event.ok === false ? 'error' : 'done',
            result: event.text,
            args: args === '{}' ? existing?.args : args,
            eventId: event.eventId,
            completedAt: Date.now(),
          });
          break;
        }

        case 'screenshot': {
          s.addAction('screenshot_preview', event.title || event.text || 'made a screenshot', {
            id: `agent_${ctx.tursoSessionId}_shot_${event.eventId || Date.now()}`,
            eventId: event.eventId,
            status: 'done',
            completedAt: Date.now(),
            screenshots: event.screenshots || [],
            result: event.text,
          });
          break;
        }

        case 'question': {
          if (event.question) {
            s.setPendingQuestion(event.question);
            s.setQuestionError(null);
            s.setQuestionSubmitting(false);
          }
          break;
        }

        case 'question_answered': {
          const answeredId = event.question?.id;
          s.setPendingQuestion((prev) =>
            !prev || !answeredId || prev.id === answeredId ? null : prev,
          );
          s.setQuestionSubmitting(false);
          s.setQuestionError(null);
          break;
        }

        case 'delta':
          ctx.assistantContent += event.text || '';
          s.updateLastMessage(ctx.assistantContent);
          break;

        case 'message':
          ctx.assistantContent = event.text || ctx.assistantContent;
          s.updateLastMessage(ctx.assistantContent);
          break;

        case 'done':
          ctx.assistantContent = event.text || ctx.assistantContent || 'Done.';
          s.updateLastMessage(ctx.assistantContent);
          ctx.completed = true;
          s.clearPendingQuestion();
          s.markAgentTimelineLoaded();
          break;

        case 'stopped':
          if (!ctx.assistantContent) s.updateLastMessage(event.text || 'Stopped.');
          ctx.completed = true;
          s.clearPendingQuestion();
          s.replaceActions(
            store().actions.map((action) =>
              action.status === 'running' || action.status === 'pending'
                ? { ...action, status: 'done' as const, completedAt: Date.now() }
                : action,
            ),
          );
          s.markAgentTimelineLoaded();
          break;

        case 'error':
          ctx.errorText = event.text || 'The project agent request failed.';
          s.clearPendingQuestion();
          s.replaceActions(
            store().actions.map((action) =>
              action.status === 'running' || action.status === 'pending'
                ? {
                    ...action,
                    status: 'error' as const,
                    result: ctx.errorText,
                    completedAt: Date.now(),
                  }
                : action,
            ),
          );
          s.markAgentTimelineLoaded();
          break;

        default:
          break;
      }

      // Save the normalized event and its cursor together.
      if (ctx.tursoSessionId || ctx.activeSession > ctx.afterSession || ctx.highestEventId > 0) {
        persistCursor();
        if (ctx.tursoSessionId) {
          void saveChatMessages(ctx.projectId, store().messages);
        }
      }
    };
  }, []);

  const submit = useCallback(
    async (userMessage: Message) => {
      if (!projectId) return;
      const store = useStore.getState();
      if (store.isRunning) return;

      store.setPersistAgentActions(true);
      store.replaceActions([], false);
      store.setCurrentThinking('');
      store.setThinkingDuration(0);

      const controller = new AbortController();
      beginRun(controller);

      const afterSession = getLatestAgentSession(useStore.getState().messages);
      const ctx: RunContext = {
        projectId,
        controller,
        actionByCall: new Map(),
        assistantContent: '',
        activeSession: afterSession,
        highestEventId: 0,
        errorText: '',
        completed: false,
        thinkingStartedAt: null,
        tursoSessionId: '',
        afterSession,
        replayHistoryOnly: false,
      };

      useStore.getState().addMessage({ role: 'assistant', content: '', createdAt: Date.now() });
      const applyEvent = makeApplyEvent(ctx);

      try {
        void syncPendingQuestions(projectId, controller.signal);
        const modelProfile =
          useStore.getState().modelChoices?.find(
            (choice) => choice.modelType === useStore.getState().selectedModel,
          )?.label || DEFAULT_MODEL_PROFILE;

        const result = await streamProjectAgent({
          projectId,
          message: userMessage,
          modelProfile,
          afterSession,
          signal: controller.signal,
          onEvent: applyEvent,
        });

        ctx.activeSession = Math.max(ctx.activeSession, result.session);
        ctx.highestEventId = Math.max(ctx.highestEventId, result.eventId);
        if (result.tursoSessionId) ctx.tursoSessionId = result.tursoSessionId;

        if (controller.signal.aborted) {
          useStore.getState().updateLastMessage(ctx.assistantContent || 'Stopped.');
          useStore.getState().clearPendingQuestion();
          useStore.getState().markAgentTimelineLoaded();
          return;
        }
        if (ctx.errorText) throw new Error(ctx.errorText);
        if (!ctx.completed) {
          throw new Error('The project agent stopped before completing its response.');
        }

        if (ctx.thinkingStartedAt) {
          const duration = Math.max(1, Math.round((Date.now() - ctx.thinkingStartedAt) / 1000));
          useStore.getState().setThinkingDuration(duration);
          useStore.getState().setThinkingStartTime(null);
        }
      } catch (error) {
        const state = useStore.getState();
        if (controller.signal.aborted || isAbortError(error)) {
          state.updateLastMessage(ctx.assistantContent || 'Stopped.');
          state.clearPendingQuestion();
          state.markAgentTimelineLoaded();
        } else {
          const msg = String((error as Error)?.message || '');
          const looksTransient = /load failed|failed to fetch|network|fetch failed/i.test(msg);
          if (looksTransient) {
            state.updateLastMessage(
              ctx.assistantContent ||
                'Connection interrupted. Reopen this chat to reload previous agent activity from the database.',
            );
          } else {
            state.updateLastMessage(`Error: ${msg || 'Failed to run the project agent.'}`);
            state.clearPendingQuestion();
          }
        }
      } finally {
        endRun(controller);
        const state = useStore.getState();
        state.setCurrentThinking('');
        state.setThinkingStartTime(null);
        setTimeout(() => useStore.getState().replaceActions([], false), 500);
        await saveChatMessages(projectId, useStore.getState().messages).catch(() => undefined);
      }
    },
    [beginRun, endRun, makeApplyEvent, projectId],
  );

  /**
   * Reconnect to an open (or unreplayed) durable session — the mobile analogue
   * of reopening the Syra tab mid-turn.
   */
  const resumeIfNeeded = useCallback(async () => {
    if (!projectId) return;
    const resumeKey = projectId;
    if (resumeKeyRef.current !== resumeKey) {
      resumeKeyRef.current = resumeKey;
      resumeDoneRef.current = false;
    }
    if (resumeDoneRef.current) return;
    if (abortRef.current) return; // another run owns the controller

    const msgs = useStore.getState().messages;
    const knownTursoId = getLatestTursoSessionId(msgs);
    const last = msgs[msgs.length - 1];
    const lastLooksIncomplete =
      last?.role === 'assistant' &&
      (!last.content ||
        (typeof last.content === 'string' &&
          (!last.content.trim() ||
            last.content.startsWith('Error: Load failed') ||
            last.content.startsWith('Error: Failed to fetch') ||
            last.content.includes('Stopped listening') ||
            last.content.includes('Connection interrupted') ||
            last.content.includes('continue working in the background') ||
            last.content.includes('reload the agent activity') ||
            last.content.includes('reload previous agent activity'))));

    const savedActions: StreamingAction[] =
      last?.role === 'assistant' && Array.isArray(last.agentActions) ? last.agentActions : [];
    const hasPersistedTimeline =
      last?.role === 'assistant' &&
      (last.agentTimelineLoaded === true || Array.isArray(last.agentActions));
    const replayHistoryOnly = Boolean(knownTursoId && !lastLooksIncomplete && !hasPersistedTimeline);

    // A completed turn with a saved timeline needs no replay.
    if (knownTursoId && hasPersistedTimeline && !lastLooksIncomplete) {
      resumeDoneRef.current = true;
      return;
    }

    let targetTursoId = knownTursoId || '';
    if (!targetTursoId) {
      // Nothing local to attach to — only continue if the server has an open session.
      const found = await findResumableAgentSession(projectId).catch(() => null);
      if (!found || (found.status && found.status !== 'open')) {
        resumeDoneRef.current = true;
        return;
      }
      targetTursoId = found.tursoSessionId;
    }

    resumeDoneRef.current = true;
    const controller = new AbortController();
    const store = useStore.getState();
    store.setPersistAgentActions(true);
    store.replaceActions(lastLooksIncomplete ? savedActions : [], false);

    const actionByCall = new Map<string, string[]>();
    if (lastLooksIncomplete) {
      for (const action of savedActions) {
        if (action.status !== 'running' && action.status !== 'pending') continue;
        const key = action.toolCallId || action.toolName;
        const pending = actionByCall.get(key) || [];
        pending.push(action.id);
        actionByCall.set(key, pending);
      }
    }

    beginRun(controller);

    const afterSession = getLatestAgentSession(msgs);
    let addedBubble = false;
    const ctx: RunContext = {
      projectId,
      controller,
      actionByCall,
      assistantContent: '',
      activeSession: afterSession,
      highestEventId: Number(last?.agentEventId) || 0,
      errorText: '',
      completed: false,
      thinkingStartedAt: null,
      tursoSessionId: targetTursoId,
      afterSession,
      replayHistoryOnly,
    };
    ctx.ensureAssistantBubble = () => {
      if (addedBubble) return;
      if ((lastLooksIncomplete || replayHistoryOnly) && last?.role === 'assistant') {
        addedBubble = true;
        return;
      }
      useStore.getState().addMessage({ role: 'assistant', content: '', createdAt: Date.now() });
      addedBubble = true;
    };

    const applyEvent = makeApplyEvent(ctx);

    try {
      await resumeProjectAgent({
        projectId,
        tursoSessionId: targetTursoId || undefined,
        afterEventId: ctx.highestEventId || undefined,
        allowCompleted: replayHistoryOnly,
        signal: controller.signal,
        onEvent: applyEvent,
      });
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        console.warn('[useAgentRun] resume failed:', (error as Error)?.message);
      }
    } finally {
      endRun(controller);
      const state = useStore.getState();
      state.setCurrentThinking('');
      state.setThinkingStartTime(null);
      state.markAgentTimelineLoaded();
      setTimeout(() => useStore.getState().replaceActions([], false), 500);
      await saveChatMessages(projectId, useStore.getState().messages).catch(() => undefined);
    }
  }, [beginRun, endRun, makeApplyEvent, projectId]);

  /**
   * Allows a fresh resume attempt — used when the app returns to the
   * foreground, which on iOS is the equivalent of reopening the Syra tab.
   */
  const resetResume = useCallback(() => {
    resumeDoneRef.current = false;
  }, []);

  /** handleStop — interrupt the durable turn *and* abort locally. */
  const stop = useCallback(() => {
    if (projectId) void interruptProjectAgent(projectId);
    const state = useStore.getState();
    const abort = state.abortCurrentRun || (abortRef.current ? () => abortRef.current?.abort() : null);
    if (abort) {
      abort();
      state.setCurrentThinking('');
      state.setThinkingStartTime(null);
      state.clearPendingQuestion();
    }
  }, [projectId]);

  return { submit, stop, resumeIfNeeded, resetResume };
}

async function syncPendingQuestions(projectId: string, signal?: AbortSignal) {
  try {
    const pending = await fetchPendingAgentQuestions(projectId, signal);
    if (signal?.aborted) return;
    if (pending.length > 0) {
      const store = useStore.getState();
      store.setPendingQuestion(pending[0]);
      store.setQuestionError(null);
    }
  } catch {
    /* ignore — the event stream remains the source of truth */
  }
}
