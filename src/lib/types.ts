/**
 * Types ported verbatim from the web app so the wire format stays identical.
 * Sources: glovix/lib/ai.ts, glovix/lib/project-agent.ts,
 * glovix/components/ActionsList.tsx, glovix/components/Chat.tsx.
 */

export type MessageContent =
  | string
  | null
  | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface FileAttachment {
  name: string;
  type: string;
  size: number;
  content?: string;
}

export interface AgentScreenshot {
  id?: string;
  viewport?: string;
  route?: string;
  imageUrl?: string;
  imageBase64?: string;
}

export interface StreamingAction {
  id: string;
  toolName: string;
  displayName: string;
  status: 'pending' | 'running' | 'done' | 'error';
  result?: string;
  args?: unknown;
  eventId?: number;
  toolCallId?: string;
  startedAt?: number;
  completedAt?: number;
  screenshots?: AgentScreenshot[];
  nestedActions?: StreamingAction[];
  subagentTaskId?: string;
}

export interface Message {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: MessageContent;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
  /** Durable Syte agent session that produced this saved assistant message. */
  agentSession?: number;
  /** Highest durable Syte activity event included in this response. */
  agentEventId?: number;
  /** Turso session UUID — replay source for prior activity. */
  tursoSessionId?: string;
  /** True once the durable session has been fully replayed. */
  agentTimelineLoaded?: boolean;
  createdAt?: number;
  agentActions?: StreamingAction[];
  /** Attached ad-hoc on the web too (via `as any`) but persisted. */
  thinking?: string;
  thinkingDuration?: number;
  attachments?: FileAttachment[];
}

export type AgentQuestionType = 'answer' | 'input' | 'slider' | 'choice' | 'multi_choice';

export interface AgentQuestionOption {
  label: string;
  value: string;
}

export interface AgentQuestion {
  id: string;
  questionType: AgentQuestionType;
  prompt: string;
  options?: AgentQuestionOption[];
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: string | number | string[];
  placeholder?: string;
  status?: 'pending' | 'answered' | string;
  answer?: unknown;
}

export type AgentQuestionAnswerValue = string | number | string[];

export type ProjectAgentEventType =
  | 'session'
  | 'processing'
  | 'thinking'
  | 'tool_started'
  | 'tool_finished'
  | 'delta'
  | 'message'
  | 'done'
  | 'error'
  | 'screenshot'
  | 'stopped'
  | 'question'
  | 'question_answered'
  | 'plan'
  | 'subagent_started'
  | 'subagent_completed'
  | 'subagent_failed'
  | 'subagent_scope';

export interface ProjectAgentEvent {
  type: ProjectAgentEventType;
  session?: number;
  sessionAuthoritative?: boolean;
  eventId?: number;
  text?: string;
  title?: string;
  tool?: string;
  toolCallId?: string;
  arguments?: unknown;
  ok?: boolean;
  tursoSessionId?: string;
  requestId?: string;
  screenshots?: AgentScreenshot[];
  question?: AgentQuestion;
  plan?: unknown;
  subagentTaskId?: string;
  subagentProfile?: string;
  /** True when the event arrived on the SSE hot path (delta semantics). */
  fromStream?: boolean;
}

export interface TursoSessionEvent {
  id: number;
  event_type: string;
  role?: string;
  title?: string;
  detail?: string;
  payload?: Record<string, unknown>;
}

export interface TursoSessionDoc {
  ok?: boolean;
  id?: string;
  project_id?: string;
  session_number?: number;
  status?: string;
  events?: TursoSessionEvent[];
  error?: string;
  message?: string;
}

/** glovix/lib/ai.ts ModelChoice */
export interface ModelChoice {
  id: string;
  label: string;
  subtitle: string;
  modelType: string;
  apiModel: string;
  iconAlt: string;
}

/** Trimmed project shape returned by GET /api/projects. */
export interface SycordProject {
  _id: string;
  id?: string;
  businessName?: string;
  businessDescription?: string;
  subdomain?: string;
  domain?: string | null;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  profileImage?: string;
  previewImage?: string;
  chatSession?: { id: string; title: string; messageCount: number } | null;
}

/* ── UI grouping (Chat.tsx:77-100) ───────────────────────────────────── */

export interface AssistantSegment {
  type: 'text' | 'tools';
  content?: MessageContent;
  toolCalls?: { call: ToolCall; result?: string }[];
}

export interface MessageGroup {
  role: 'user' | 'assistant';
  content: MessageContent;
  thinking?: string;
  thinkingDuration?: number;
  agentActions?: StreamingAction[];
  attachments?: FileAttachment[];
  createdAt?: number;
  toolCalls?: { call: ToolCall; result?: string }[];
  segments?: AssistantSegment[];
}
