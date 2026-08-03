import type {
  AgentQuestion,
  AgentQuestionAnswerValue,
  AgentQuestionType,
  AgentScreenshot,
  Message,
  ProjectAgentEvent,
  TursoSessionDoc,
  TursoSessionEvent,
} from './types';
import { AbortError, fetchJson, isAbortError, isTransientNetworkError, sleep } from './http';
import { openSse } from './sse';

/**
 * Faithful port of `glovix/lib/project-agent.ts`.
 *
 * The durable contract is unchanged:
 *   1. POST /api/projects/{id}/agent           → { request_id, turso_session_id }
 *   2. GET  /api/workspace/sycord/agent-activity?live=1  (SSE hot path)
 *   3. GET  /api/workspace/sycord/agent-session?sessionId=…  (durable poll)
 * Both observers feed the same normalizer and dedupe on the durable event id.
 */

/** Fast first polls so token/thinking events appear quickly after submit. */
const POLL_INTERVAL_FAST_MS = 350;
const POLL_INTERVAL_IDLE_MS = 900;
const POLL_INTERVAL_MAX_MS = 2000;
const MAX_POLL_MS = 10 * 60 * 1000;
const TRANSIENT_RETRIES = 8;

type SubmitAgentResponse = {
  ok?: boolean;
  request_id?: string;
  status?: string;
  turso_session_id?: string;
  session_number?: number;
  session_url?: string;
  message?: string;
  error?: string;
};

type ResumeAgentResponse = {
  ok?: boolean;
  resume_session?: {
    id: string;
    session_number?: number | null;
    status?: string | null;
    session_url?: string;
  } | null;
  open_session?: { id: string; status?: string } | null;
  message?: string;
};

export function getLatestAgentSession(messages: Message[]): number {
  return messages.reduce((latest, message) => {
    const session = Number(message.agentSession || 0);
    return Number.isSafeInteger(session) && session > latest ? session : latest;
  }, 0);
}

export function getLatestTursoSessionId(messages: Message[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const id = messages[i]?.tursoSessionId;
    if (typeof id === 'string' && id.trim()) return id.trim();
  }
  return null;
}

/** Images/attachments are flattened to text — the agent API takes a string. */
function messageToText(message: Message): string {
  if (typeof message.content === 'string') return message.content.trim();
  if (!Array.isArray(message.content)) return '';
  return message.content
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join('\n\n')
    .trim();
}

function eventText(event: TursoSessionEvent): string {
  const payload = event.payload || {};
  const preferred =
    payload.reply ?? payload.error ?? payload.delta ?? payload.text ?? event.detail ?? '';
  return typeof preferred === 'string' ? preferred : JSON.stringify(preferred);
}

const QUESTION_TYPES = new Set<AgentQuestionType>([
  'answer',
  'input',
  'slider',
  'choice',
  'multi_choice',
]);

function asFiniteNumber(value: unknown): number | undefined {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function normalizeQuestionOptions(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  const options: { label: string; value: string }[] = [];
  for (const item of raw) {
    if (typeof item === 'string' || typeof item === 'number') {
      const value = String(item);
      options.push({ label: value, value });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const value =
      obj.value != null
        ? String(obj.value)
        : obj.id != null
          ? String(obj.id)
          : obj.label != null
            ? String(obj.label)
            : obj.name != null
              ? String(obj.name)
              : '';
    if (!value) continue;
    const label = obj.label != null ? String(obj.label) : obj.name != null ? String(obj.name) : value;
    options.push({ label, value });
  }
  return options.length > 0 ? options : undefined;
}

export function normalizeAgentQuestion(
  payload: Record<string, unknown> | null | undefined,
  fallback?: { title?: string; detail?: string },
): AgentQuestion | null {
  if (!payload || typeof payload !== 'object') return null;

  const nested =
    payload.question && typeof payload.question === 'object'
      ? (payload.question as Record<string, unknown>)
      : null;
  const source = nested || payload;

  const idRaw = source.question_id ?? source.id ?? payload.question_id ?? payload.id;
  const id = typeof idRaw === 'string' || typeof idRaw === 'number' ? String(idRaw).trim() : '';
  if (!id) return null;

  const typeRaw = String(
    source.question_type ?? source.type ?? payload.question_type ?? payload.type ?? 'input',
  )
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  const questionType: AgentQuestionType = QUESTION_TYPES.has(typeRaw as AgentQuestionType)
    ? (typeRaw as AgentQuestionType)
    : typeRaw === 'multichoice' || typeRaw === 'multi'
      ? 'multi_choice'
      : typeRaw === 'text' || typeRaw === 'freeform'
        ? 'input'
        : typeRaw === 'number' || typeRaw === 'range'
          ? 'slider'
          : typeRaw === 'confirm' || typeRaw === 'ack'
            ? 'answer'
            : 'input';

  const prompt =
    (typeof source.prompt === 'string' && source.prompt.trim()) ||
    (typeof source.question === 'string' && source.question.trim()) ||
    (typeof source.text === 'string' && source.text.trim()) ||
    (typeof source.message === 'string' && source.message.trim()) ||
    (typeof payload.prompt === 'string' && payload.prompt.trim()) ||
    (typeof fallback?.detail === 'string' && fallback.detail.trim()) ||
    (typeof fallback?.title === 'string' && fallback.title.trim()) ||
    'Question';

  const min = asFiniteNumber(source.min ?? source.min_value ?? source.minimum);
  const max = asFiniteNumber(source.max ?? source.max_value ?? source.maximum);
  const step = asFiniteNumber(source.step ?? source.step_value) ?? 1;
  const defaultRaw = source.default ?? source.default_value ?? source.value ?? source.initial;
  let defaultValue: string | number | string[] | undefined;
  if (Array.isArray(defaultRaw)) defaultValue = defaultRaw.map(String);
  else if (typeof defaultRaw === 'number' && Number.isFinite(defaultRaw)) defaultValue = defaultRaw;
  else if (typeof defaultRaw === 'string') defaultValue = defaultRaw;

  const placeholder =
    typeof source.placeholder === 'string'
      ? source.placeholder
      : typeof source.hint === 'string'
        ? source.hint
        : undefined;

  const status =
    typeof source.status === 'string'
      ? source.status
      : typeof payload.status === 'string'
        ? payload.status
        : undefined;

  return {
    id,
    questionType,
    prompt,
    options: normalizeQuestionOptions(source.options ?? source.choices ?? payload.options),
    min,
    max,
    step,
    defaultValue,
    placeholder,
    status,
    answer: source.answer ?? payload.answer,
  };
}

function normalizeScreenshots(
  payload: Record<string, unknown>,
  projectId?: string,
): AgentScreenshot[] {
  const raw = payload.screenshots;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map((item, index) => {
      const shot = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id =
        typeof shot.id === 'string'
          ? shot.id
          : typeof shot.screenshot_id === 'string'
            ? shot.screenshot_id
            : undefined;
      const imageBase64 =
        typeof shot.chat_image_base64 === 'string'
          ? shot.chat_image_base64
          : typeof shot.image_base64 === 'string'
            ? shot.image_base64
            : undefined;
      let imageUrl = typeof shot.image_url === 'string' ? shot.image_url : undefined;
      if (!imageUrl && id && projectId) {
        imageUrl = `/api/projects/${encodeURIComponent(projectId)}/agent/screenshots/${encodeURIComponent(id)}?variant=full`;
      } else if (imageUrl && imageUrl.startsWith('/') && !imageUrl.startsWith('/api/projects/')) {
        if (id && projectId) {
          imageUrl = `/api/projects/${encodeURIComponent(projectId)}/agent/screenshots/${encodeURIComponent(id)}?variant=full`;
        } else {
          imageUrl = `https://sycord.site${imageUrl}`;
        }
      }
      return {
        id,
        viewport: typeof shot.viewport === 'string' ? shot.viewport : index === 0 ? 'desktop' : 'phone',
        route: typeof shot.route === 'string' ? shot.route : undefined,
        imageUrl,
        imageBase64: imageBase64
          ? imageBase64.startsWith('data:')
            ? imageBase64
            : `data:image/png;base64,${imageBase64}`
          : undefined,
      };
    })
    .filter((shot) => shot.imageUrl || shot.imageBase64);
}

/** glovix/lib/project-agent.ts:normalizeTursoEvent — the shared event vocabulary. */
export function normalizeTursoEvent(
  event: TursoSessionEvent,
  session: number,
  tursoSessionId?: string,
  requestId?: string,
  projectId?: string,
  fromStream = false,
): ProjectAgentEvent | null {
  const payload = event.payload || {};
  const rawToolCallId = payload.tool_call_id ?? payload.call_id;
  const payloadSession =
    typeof payload.session === 'number' ? payload.session : Number(payload.session) || undefined;
  const payloadTurso =
    typeof payload.turso_session_id === 'string' ? payload.turso_session_id : undefined;
  const payloadRequestId = typeof payload.request_id === 'string' ? payload.request_id : undefined;
  const rawSubagentId = payload.subagent_task_id ?? payload.task_id;

  const common = {
    session: payloadSession || session,
    eventId: Number(event.id) || undefined,
    text: eventText(event),
    title: event.title,
    toolCallId:
      typeof rawToolCallId === 'string' || typeof rawToolCallId === 'number'
        ? String(rawToolCallId)
        : undefined,
    tursoSessionId: payloadTurso || tursoSessionId,
    requestId: payloadRequestId || requestId,
    fromStream,
    subagentTaskId:
      typeof rawSubagentId === 'string' || typeof rawSubagentId === 'number'
        ? String(rawSubagentId)
        : undefined,
    subagentProfile:
      typeof payload.profile === 'string'
        ? payload.profile
        : typeof payload.subagent_type === 'string'
          ? payload.subagent_type
          : undefined,
  };

  switch (event.event_type) {
    case 'request_started':
    case 'processing':
    case 'status':
      return { type: 'processing', ...common };
    case 'thinking':
    case 'thinking_delta':
      return { type: 'thinking', ...common };
    case 'plan':
      return {
        type: 'plan',
        ...common,
        plan: payload.plan ?? payload,
        arguments: payload,
        tool: 'update_plan',
      };
    case 'screenshot':
      return {
        type: 'screenshot',
        ...common,
        screenshots: normalizeScreenshots(payload, projectId),
        text: event.detail || event.title || 'made a screenshot',
      };
    case 'question': {
      const question = normalizeAgentQuestion(payload, {
        title: event.title,
        detail: event.detail,
      });
      if (!question) return null;
      return { type: 'question', ...common, question, text: question.prompt };
    }
    case 'question_answered': {
      const question = normalizeAgentQuestion(payload, {
        title: event.title,
        detail: event.detail,
      });
      return {
        type: 'question_answered',
        ...common,
        question: question || undefined,
        text: event.detail || event.title || 'Question answered',
      };
    }
    case 'tool_call':
      return {
        type: payload.phase === 'finished' ? 'tool_finished' : 'tool_started',
        ...common,
        tool: typeof payload.tool === 'string' ? payload.tool : event.title,
        arguments: payload.arguments ?? payload,
        ok: payload.ok === true,
      };
    case 'tool_call_started':
      return {
        type: 'tool_started',
        ...common,
        tool: typeof payload.tool === 'string' ? payload.tool : event.title,
        arguments: payload.arguments ?? payload,
      };
    case 'tool_call_finished':
    case 'tool_error':
      return {
        type: 'tool_finished',
        ...common,
        tool: typeof payload.tool === 'string' ? payload.tool : event.title,
        arguments: payload.arguments ?? payload,
        ok: event.event_type === 'tool_error' ? false : payload.ok !== false,
      };
    case 'file_created':
    case 'file_modified':
    case 'file_deleted':
    case 'file_read':
    case 'file_search':
    case 'file_changed':
    case 'command_run':
    case 'command_output':
      return {
        type: 'tool_finished',
        ...common,
        tool: event.event_type,
        arguments: {
          ...payload,
          ...(event.event_type.startsWith('command') && !payload.command && event.detail
            ? { command: event.detail }
            : {}),
          ...(!event.event_type.startsWith('command') && !payload.path && event.detail
            ? { path: event.detail }
            : {}),
          ...(event.event_type === 'file_search' && !payload.query && event.detail
            ? { query: event.detail, pattern: event.detail }
            : {}),
        },
        ok: payload.ok !== false,
      };
    case 'subagent_started':
      return {
        type: 'subagent_started',
        ...common,
        tool: 'subagent',
        arguments: payload,
        text: event.detail || event.title || 'Subagent started',
      };
    case 'subagent_completed':
      return {
        type: 'subagent_completed',
        ...common,
        tool: 'subagent',
        arguments: payload,
        ok: true,
        text: event.detail || event.title || 'Subagent completed',
      };
    case 'subagent_failed':
      return {
        type: 'subagent_failed',
        ...common,
        tool: 'subagent',
        arguments: payload,
        ok: false,
        text:
          event.detail || (typeof payload.error === 'string' ? payload.error : 'Subagent failed'),
      };
    case 'subagent_scope':
      return {
        type: 'subagent_scope',
        ...common,
        tool: 'subagent',
        arguments: payload,
        text: event.detail || event.title || 'Subagent scope',
      };
    case 'token_delta':
      return { type: 'delta', ...common };
    case 'message_snapshot':
    case 'assistant_message':
      return { type: 'message', ...common };
    case 'request_completed':
      return { type: 'done', ...common };
    case 'request_failed':
      return { type: 'error', ...common };
    case 'session_stopped':
    case 'agent_stopped':
      return {
        type: 'stopped',
        ...common,
        text:
          event.detail || (typeof payload.reason === 'string' ? payload.reason : 'Agent stopped.'),
      };
    // user_message / heartbeat / usage / service_action / agent_started / agent_restarted
    default:
      return null;
  }
}

function parseSseData(id: number, eventName: string, data: string): TursoSessionEvent | null {
  try {
    const parsed = JSON.parse(data) as Record<string, unknown>;
    const eventType =
      (typeof parsed.event_type === 'string' && parsed.event_type) || eventName || 'status';
    const payload =
      parsed.payload && typeof parsed.payload === 'object'
        ? (parsed.payload as Record<string, unknown>)
        : {};
    return {
      id: Number(parsed.id) || id || 0,
      event_type: eventType,
      role: typeof parsed.role === 'string' ? parsed.role : undefined,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      detail: typeof parsed.detail === 'string' ? parsed.detail : undefined,
      payload,
    };
  } catch {
    return null;
  }
}

/**
 * Consume the Syte SSE hot path (token_delta / thinking_delta skip Turso).
 * Resolves when the stream ends or a terminal event arrives.
 */
export function streamAgentActivitySse(options: {
  projectId: string;
  sinceId?: number;
  session?: number | string;
  requestId?: string;
  tursoSessionId?: string;
  signal?: AbortSignal;
  onEvent: (event: ProjectAgentEvent) => void;
  onEventId?: (eventId: number) => void;
}): Promise<{ lastEventId: number; terminal: boolean }> {
  let sinceId = Math.max(0, options.sinceId || 0);
  let lastEventId = sinceId;
  let terminal = false;
  let session = Math.max(0, Number(options.session) || 0);

  const url =
    `/api/workspace/sycord/agent-activity?projectId=${encodeURIComponent(options.projectId)}` +
    `&live=1&since_id=${sinceId}` +
    (options.session ? `&session=${encodeURIComponent(String(options.session))}` : '');

  return new Promise((resolve, reject) => {
    let settled = false;
    const handle = openSse(url, {
      signal: options.signal,
      onEvent: (raw) => {
        const parsed = parseSseData(raw.id, raw.event, raw.data);
        if (!parsed) return;

        const id = Number(parsed.id) || 0;
        if (id && id <= sinceId) return;
        if (id) {
          sinceId = Math.max(sinceId, id);
          lastEventId = Math.max(lastEventId, id);
          options.onEventId?.(lastEventId);
        }

        const eventRequestId = parsed.payload?.request_id;
        if (
          options.requestId &&
          typeof eventRequestId === 'string' &&
          eventRequestId &&
          eventRequestId !== options.requestId
        ) {
          return;
        }

        const payloadSession =
          typeof parsed.payload?.session === 'number'
            ? (parsed.payload.session as number)
            : Number(parsed.payload?.session) || 0;
        if (payloadSession > 0) session = payloadSession;

        const normalized = normalizeTursoEvent(
          parsed,
          session,
          options.tursoSessionId,
          options.requestId,
          options.projectId,
          true,
        );
        if (!normalized) return;
        options.onEvent(normalized);
        if (
          normalized.type === 'done' ||
          normalized.type === 'error' ||
          normalized.type === 'stopped'
        ) {
          terminal = true;
          if (!settled) {
            settled = true;
            handle.close();
            resolve({ lastEventId, terminal });
          }
        }
      },
      onClose: () => {
        if (settled) return;
        settled = true;
        resolve({ lastEventId, terminal });
      },
      onError: (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      },
    });
  });
}

async function fetchTursoSession(
  projectId: string,
  tursoSessionId: string,
  sinceId: number,
  signal?: AbortSignal,
): Promise<TursoSessionDoc> {
  const url =
    `/api/workspace/sycord/agent-session?sessionId=${encodeURIComponent(tursoSessionId)}` +
    `&projectId=${encodeURIComponent(projectId)}` +
    `&since_id=${sinceId}`;
  return fetchJson<TursoSessionDoc>(url, { signal });
}

/**
 * Observe a durable Turso agent session until it leaves status "open".
 * SSE is the hot path; the Turso poll is the durable fallback and the
 * authoritative source of the terminal status.
 */
export async function pollTursoAgentSession(options: {
  projectId: string;
  tursoSessionId: string;
  requestId?: string;
  sessionNumber?: number;
  afterEventId?: number;
  signal?: AbortSignal;
  onEvent: (event: ProjectAgentEvent) => void;
}): Promise<{ session: number; eventId: number; status: string }> {
  let sinceId = Math.max(0, options.afterEventId || 0);
  let session = Math.max(0, options.sessionNumber || 0);
  let sessionAuthoritative = session > 0;
  let eventId = sinceId;
  let terminal = false;
  let status = 'open';
  let transientFailures = 0;
  let idlePolls = 0;
  let pollIntervalMs = POLL_INTERVAL_FAST_MS;
  const startedAt = Date.now();
  const seenEventIds = new Set<number>();

  options.onEvent({
    type: 'session',
    session: session || undefined,
    sessionAuthoritative,
    tursoSessionId: options.tursoSessionId,
    requestId: options.requestId,
    eventId: eventId || undefined,
  });

  const emitNormalized = (normalized: ProjectAgentEvent) => {
    if (normalized.eventId) {
      if (seenEventIds.has(normalized.eventId)) return;
      seenEventIds.add(normalized.eventId);
      sinceId = Math.max(sinceId, normalized.eventId);
      eventId = Math.max(eventId, normalized.eventId);
    }
    if (normalized.session) {
      if (!sessionAuthoritative || normalized.session !== session) {
        session = normalized.session;
        if (normalized.sessionAuthoritative || normalized.fromStream) sessionAuthoritative = true;
      }
    }
    options.onEvent(normalized);
    if (normalized.type === 'done' || normalized.type === 'error' || normalized.type === 'stopped') {
      terminal = true;
      status =
        normalized.type === 'error'
          ? 'failed'
          : normalized.type === 'stopped'
            ? 'stopped'
            : 'completed';
    }
  };

  const streamAbort = new AbortController();
  const onParentAbort = () => streamAbort.abort();
  options.signal?.addEventListener('abort', onParentAbort);

  const streamPromise = streamAgentActivitySse({
    projectId: options.projectId,
    sinceId,
    session: session || undefined,
    requestId: options.requestId,
    tursoSessionId: options.tursoSessionId,
    signal: streamAbort.signal,
    onEvent: emitNormalized,
    onEventId: (id) => {
      sinceId = Math.max(sinceId, id);
      eventId = Math.max(eventId, id);
    },
  }).catch((error) => {
    if (options.signal?.aborted || isAbortError(error)) {
      return { lastEventId: eventId, terminal };
    }
    // SSE may be unavailable — Turso poll remains the source of truth.
    console.warn('[project-agent] SSE unavailable, falling back to Turso poll:', error?.message);
    return { lastEventId: eventId, terminal: false };
  });

  try {
    while (!terminal) {
      if (options.signal?.aborted) throw new AbortError();
      if (Date.now() - startedAt > MAX_POLL_MS) {
        throw new Error('Timed out waiting for the Turso agent session to finish.');
      }

      let doc: TursoSessionDoc;
      try {
        doc = await fetchTursoSession(
          options.projectId,
          options.tursoSessionId,
          sinceId,
          options.signal,
        );
        transientFailures = 0;
      } catch (error) {
        if (options.signal?.aborted || isAbortError(error)) throw error;
        if (isTransientNetworkError(error) && transientFailures < TRANSIENT_RETRIES) {
          transientFailures++;
          await sleep(pollIntervalMs * Math.min(transientFailures, 4), options.signal);
          continue;
        }
        throw error;
      }

      const durableSession = Number(doc.session_number) || 0;
      if (durableSession > 0 && (!sessionAuthoritative || session !== durableSession)) {
        session = durableSession;
        sessionAuthoritative = true;
        options.onEvent({
          type: 'session',
          session,
          sessionAuthoritative: true,
          tursoSessionId: options.tursoSessionId,
          requestId: options.requestId,
          eventId: eventId || undefined,
        });
      }

      let sawNewEvent = false;
      for (const event of doc.events || []) {
        const id = Number(event.id) || 0;
        if (id && id <= sinceId) continue;
        if (id && seenEventIds.has(id)) {
          sinceId = Math.max(sinceId, id);
          continue;
        }

        const eventRequestId = event.payload?.request_id;
        if (
          options.requestId &&
          typeof eventRequestId === 'string' &&
          eventRequestId &&
          eventRequestId !== options.requestId
        ) {
          if (id) sinceId = Math.max(sinceId, id);
          continue;
        }

        const normalized = normalizeTursoEvent(
          event,
          session,
          options.tursoSessionId,
          options.requestId,
          options.projectId,
          false,
        );
        if (!normalized) {
          if (id) {
            seenEventIds.add(id);
            sinceId = Math.max(sinceId, id);
            eventId = Math.max(eventId, id);
          }
          continue;
        }
        sawNewEvent = true;
        emitNormalized(normalized);
        if (terminal) break;
      }

      if (terminal) break;

      status = doc.status || status;
      if (status && status !== 'open') {
        if (status === 'failed' || status === 'cancelled') {
          emitNormalized({
            type: 'error',
            session: session || undefined,
            eventId: eventId || undefined,
            text: `Agent session ${status}.`,
            tursoSessionId: options.tursoSessionId,
            requestId: options.requestId,
          });
        } else if (status === 'stopped') {
          emitNormalized({
            type: 'stopped',
            session: session || undefined,
            eventId: eventId || undefined,
            text: 'Agent stopped.',
            tursoSessionId: options.tursoSessionId,
            requestId: options.requestId,
          });
        } else {
          emitNormalized({
            type: 'done',
            session: session || undefined,
            eventId: eventId || undefined,
            text: '',
            tursoSessionId: options.tursoSessionId,
            requestId: options.requestId,
          });
        }
        break;
      }

      if (sawNewEvent) {
        idlePolls = 0;
        pollIntervalMs = POLL_INTERVAL_FAST_MS;
      } else {
        idlePolls += 1;
        pollIntervalMs = Math.min(
          POLL_INTERVAL_MAX_MS,
          idlePolls <= 2 ? POLL_INTERVAL_FAST_MS : POLL_INTERVAL_IDLE_MS + (idlePolls - 3) * 200,
        );
      }

      await sleep(pollIntervalMs, options.signal);
    }
  } finally {
    streamAbort.abort();
    options.signal?.removeEventListener('abort', onParentAbort);
    await streamPromise.catch(() => null);
  }

  return { session, eventId, status };
}

/** Look up an open (or latest) Turso session for resume after the user left. */
export async function findResumableAgentSession(
  projectId: string,
  options?: { signal?: AbortSignal; allowCompleted?: boolean },
): Promise<{ tursoSessionId: string; sessionNumber?: number; status?: string } | null> {
  const data = await fetchJson<ResumeAgentResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/agent?resume=1`,
    { signal: options?.signal },
  );
  const open = data.open_session;
  if (open?.id) {
    return {
      tursoSessionId: open.id,
      sessionNumber:
        (data.resume_session?.id === open.id ? data.resume_session?.session_number : undefined) ??
        undefined,
      status: open.status ?? 'open',
    };
  }
  const target = data.resume_session;
  if (!target?.id) return null;
  if (!options?.allowCompleted && target.status && target.status !== 'open') return null;
  return {
    tursoSessionId: target.id,
    sessionNumber: target.session_number ?? undefined,
    status: target.status ?? undefined,
  };
}

/** Resume observing a known or discovered Turso session (no new agent_change). */
export async function resumeProjectAgent(options: {
  projectId: string;
  tursoSessionId?: string;
  afterEventId?: number;
  signal?: AbortSignal;
  allowCompleted?: boolean;
  onEvent: (event: ProjectAgentEvent) => void;
}): Promise<{ session: number; eventId: number; tursoSessionId: string; status: string } | null> {
  let tursoSessionId = options.tursoSessionId?.trim() || '';
  let sessionNumber: number | undefined;

  if (!tursoSessionId) {
    const found = await findResumableAgentSession(options.projectId, {
      signal: options.signal,
      allowCompleted: options.allowCompleted,
    });
    if (!found) return null;
    if (!options.allowCompleted && found.status && found.status !== 'open') return null;
    tursoSessionId = found.tursoSessionId;
    sessionNumber = found.sessionNumber;
  }

  const result = await pollTursoAgentSession({
    projectId: options.projectId,
    tursoSessionId,
    sessionNumber,
    afterEventId: options.afterEventId,
    signal: options.signal,
    onEvent: options.onEvent,
  });

  return {
    session: result.session,
    eventId: result.eventId,
    tursoSessionId,
    status: result.status,
  };
}

/** Submit a durable agent turn, then observe it. Only the new user turn is sent. */
export async function streamProjectAgent(options: {
  projectId: string;
  message: Message;
  modelProfile: string;
  afterSession: number;
  signal?: AbortSignal;
  onEvent: (event: ProjectAgentEvent) => void;
}): Promise<{ session: number; eventId: number; tursoSessionId: string; requestId: string }> {
  const text = messageToText(options.message);
  if (!text) throw new Error('The agent message is empty.');

  let submit: SubmitAgentResponse;
  try {
    submit = await fetchJson<SubmitAgentResponse>(
      `/api/projects/${encodeURIComponent(options.projectId)}/agent`,
      {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          modelProfile: options.modelProfile,
          afterSession: options.afterSession,
        }),
        signal: options.signal,
      },
    );
  } catch (error) {
    if (isTransientNetworkError(error)) {
      // Submit may have succeeded — attach to the open Turso session instead.
      const resumed = await resumeProjectAgent({
        projectId: options.projectId,
        signal: options.signal,
        onEvent: options.onEvent,
      }).catch(() => null);
      if (resumed) {
        return {
          session: resumed.session,
          eventId: resumed.eventId,
          tursoSessionId: resumed.tursoSessionId,
          requestId: '',
        };
      }
    }
    throw error;
  }

  const tursoSessionId = submit.turso_session_id;
  const requestId = submit.request_id || '';
  if (!tursoSessionId) {
    throw new Error(submit.message || 'Agent did not return a Turso session id.');
  }

  const sessionNumber = Number(submit.session_number) || options.afterSession + 1;
  options.onEvent({
    type: 'session',
    session: sessionNumber,
    sessionAuthoritative: false,
    tursoSessionId,
    requestId,
  });

  const polled = await pollTursoAgentSession({
    projectId: options.projectId,
    tursoSessionId,
    requestId: requestId || undefined,
    sessionNumber,
    signal: options.signal,
    onEvent: options.onEvent,
  });

  return { session: polled.session, eventId: polled.eventId, tursoSessionId, requestId };
}

/** GET /api/projects/{id}/agent/questions?status=pending */
export async function fetchPendingAgentQuestions(
  projectId: string,
  signal?: AbortSignal,
): Promise<AgentQuestion[]> {
  const data = await fetchJson<{ ok?: boolean; questions?: Array<Record<string, unknown>> }>(
    `/api/projects/${encodeURIComponent(projectId)}/agent/questions?status=pending&limit=20`,
    { signal },
  );
  const list = Array.isArray(data.questions) ? data.questions : [];
  const normalized: AgentQuestion[] = [];
  for (const raw of list) {
    const q = normalizeAgentQuestion(raw);
    if (q && (!q.status || q.status === 'pending')) normalized.push(q);
  }
  return normalized;
}

/** POST /api/projects/{id}/agent/questions/{questionId}/answer */
export async function answerProjectAgentQuestion(
  projectId: string,
  questionId: string,
  answer: AgentQuestionAnswerValue,
): Promise<{ ok: boolean; message?: string }> {
  try {
    await fetchJson(
      `/api/projects/${encodeURIComponent(projectId)}/agent/questions/${encodeURIComponent(questionId)}/answer`,
      { method: 'POST', body: JSON.stringify({ answer }) },
    );
    return { ok: true };
  } catch (error) {
    return { ok: false, message: (error as Error)?.message || 'Failed to submit answer.' };
  }
}

/** POST /api/projects/{id}/agent/interrupt — cancels the durable turn. */
export async function interruptProjectAgent(projectId: string): Promise<void> {
  await fetchJson(`/api/projects/${encodeURIComponent(projectId)}/agent/interrupt`, {
    method: 'POST',
  }).catch(() => undefined);
}
