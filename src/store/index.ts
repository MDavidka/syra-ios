import { create } from 'zustand';
import type {
  AgentQuestion,
  Message,
  ModelChoice,
  StreamingAction,
  SycordProject,
} from '../lib/types';
import { DEFAULT_MODEL_PROFILE } from '../lib/config';

/**
 * Port of the slices of `glovix/store/index.ts` + the Chat.tsx local state that
 * the Syra chat actually uses. Run state deliberately lives in the store (as on
 * the web) so the stop button can never get stuck after a remount.
 */

export type AuthState = 'unknown' | 'signed-out' | 'signed-in';

interface SyraState {
  /* auth + project selection (replaces the web's route params) */
  authState: AuthState;
  project: SycordProject | null;
  projects: SycordProject[];
  projectsLoading: boolean;

  /* chat */
  messages: Message[];
  isRunning: boolean;
  abortCurrentRun: (() => void) | null;

  /* live agent timeline */
  actions: StreamingAction[];
  persistAgentActions: boolean;

  /* thinking */
  currentThinking: string;
  thinkingDuration: number;
  thinkingStartTime: number | null;

  /* interactive questions */
  pendingQuestion: AgentQuestion | null;
  questionSubmitting: boolean;
  questionError: string | null;

  /* models */
  selectedModel: string;
  modelChoices: ModelChoice[] | null;
  modelsLoading: boolean;
  modelsError: string | null;

  setAuthState: (state: AuthState) => void;
  setProject: (project: SycordProject | null) => void;
  setProjects: (projects: SycordProject[]) => void;
  setProjectsLoading: (loading: boolean) => void;

  setMessages: (messages: Message[]) => void;
  addMessage: (message: Message) => void;
  updateLastMessage: (
    content: string,
    toolCalls?: Message['tool_calls'],
    thinking?: string,
    thinkingDuration?: number,
  ) => void;

  setIsRunning: (isRunning: boolean) => void;
  setAbortCurrentRun: (abort: (() => void) | null) => void;

  setPersistAgentActions: (persist: boolean) => void;
  replaceActions: (actions: StreamingAction[], persist?: boolean) => void;
  addAction: (toolName: string, displayName: string, metadata?: Partial<StreamingAction>) => string;
  updateAction: (id: string, updates: Partial<StreamingAction>) => void;
  markAgentTimelineLoaded: () => void;

  setCurrentThinking: (value: string | ((prev: string) => string)) => void;
  setThinkingDuration: (value: number) => void;
  setThinkingStartTime: (value: number | null) => void;

  setPendingQuestion: (
    value: AgentQuestion | null | ((prev: AgentQuestion | null) => AgentQuestion | null),
  ) => void;
  setQuestionSubmitting: (value: boolean) => void;
  setQuestionError: (value: string | null) => void;
  clearPendingQuestion: () => void;

  setSelectedModel: (model: string) => void;
  setModelChoices: (choices: ModelChoice[] | null) => void;
  setModelsLoading: (loading: boolean) => void;
  setModelsError: (error: string | null) => void;
}

function lastAssistantIndex(messages: Message[]): number | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') return i;
  }
  return undefined;
}

export const useStore = create<SyraState>((set, get) => ({
  authState: 'unknown',
  project: null,
  projects: [],
  projectsLoading: false,

  messages: [],
  isRunning: false,
  abortCurrentRun: null,

  actions: [],
  persistAgentActions: false,

  currentThinking: '',
  thinkingDuration: 0,
  thinkingStartTime: null,

  pendingQuestion: null,
  questionSubmitting: false,
  questionError: null,

  selectedModel: DEFAULT_MODEL_PROFILE,
  modelChoices: null,
  modelsLoading: false,
  modelsError: null,

  setAuthState: (authState) => set({ authState }),
  setProject: (project) => set({ project }),
  setProjects: (projects) => set({ projects }),
  setProjectsLoading: (projectsLoading) => set({ projectsLoading }),

  setMessages: (messages) => set({ messages }),
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  updateLastMessage: (content, toolCalls, thinking, thinkingDuration) =>
    set((state) => {
      const messages = state.messages;
      if (messages.length > 0) {
        const lastMsg = messages[messages.length - 1];
        lastMsg.content = content;
        if (toolCalls) lastMsg.tool_calls = toolCalls;
        if (thinking) lastMsg.thinking = thinking;
        if (thinkingDuration !== undefined) lastMsg.thinkingDuration = thinkingDuration;
      }
      // New array ref to trigger a re-render (web parity).
      return { messages: [...messages] };
    }),

  setIsRunning: (isRunning) => set({ isRunning }),
  setAbortCurrentRun: (abortCurrentRun) => set({ abortCurrentRun }),

  setPersistAgentActions: (persistAgentActions) => set({ persistAgentActions }),

  replaceActions: (actions, persist = true) => {
    set({ actions });
    if (!persist || !get().persistAgentActions) return;
    const state = get();
    const index = lastAssistantIndex(state.messages);
    if (index === undefined) return;
    const nextMessages = [...state.messages];
    nextMessages[index] = {
      ...nextMessages[index],
      agentActions: actions.map((action) => ({ ...action })),
    };
    set({ messages: nextMessages });
  },

  addAction: (toolName, displayName, metadata) => {
    const id = metadata?.id || Math.random().toString(36).substring(7);
    const current = get().actions;
    if (current.some((action) => action.id === id)) return id;
    get().replaceActions([
      ...current,
      {
        id,
        toolName,
        displayName,
        status: 'pending',
        startedAt: Date.now(),
        ...metadata,
      },
    ]);
    return id;
  },

  updateAction: (id, updates) => {
    get().replaceActions(
      get().actions.map((action) => (action.id === id ? { ...action, ...updates } : action)),
    );
  },

  markAgentTimelineLoaded: () => {
    const state = get();
    const index = lastAssistantIndex(state.messages);
    if (index === undefined) return;
    const nextMessages = [...state.messages];
    nextMessages[index] = {
      ...nextMessages[index],
      agentTimelineLoaded: true,
      agentActions: state.actions.map((action) => ({ ...action })),
    };
    set({ messages: nextMessages });
  },

  setCurrentThinking: (value) =>
    set((state) => ({
      currentThinking: typeof value === 'function' ? value(state.currentThinking) : value,
    })),
  setThinkingDuration: (thinkingDuration) => set({ thinkingDuration }),
  setThinkingStartTime: (thinkingStartTime) => set({ thinkingStartTime }),

  setPendingQuestion: (value) =>
    set((state) => ({
      pendingQuestion: typeof value === 'function' ? value(state.pendingQuestion) : value,
    })),
  setQuestionSubmitting: (questionSubmitting) => set({ questionSubmitting }),
  setQuestionError: (questionError) => set({ questionError }),
  clearPendingQuestion: () =>
    set({ pendingQuestion: null, questionError: null, questionSubmitting: false }),

  setSelectedModel: (selectedModel) => set({ selectedModel }),
  setModelChoices: (modelChoices) => set({ modelChoices }),
  setModelsLoading: (modelsLoading) => set({ modelsLoading }),
  setModelsError: (modelsError) => set({ modelsError }),
}));
