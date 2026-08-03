import type { AssistantSegment, Message, MessageGroup } from './types';

/**
 * Port of the `groupedMessages` memo in `glovix/components/Chat.tsx:720-836`.
 *
 * A user message closes the current group; consecutive assistant messages merge
 * into one group whose ordered `segments` interleave text and tool blocks; tool
 * messages attach their output to the matching tool call.
 */
export function groupMessages(messages: Message[]): MessageGroup[] {
  const groups: MessageGroup[] = [];
  let currentGroup: MessageGroup | null = null;

  for (const msg of messages) {
    if (msg.role === 'user') {
      if (currentGroup) groups.push(currentGroup);
      currentGroup = {
        role: 'user',
        content: msg.content,
        attachments: msg.attachments,
        createdAt: msg.createdAt,
      };
    } else if (msg.role === 'assistant') {
      if (currentGroup && currentGroup.role === 'assistant') {
        if (!currentGroup.segments) currentGroup.segments = [];

        if (msg.content) {
          const textContent = typeof msg.content === 'string' ? msg.content : '';
          if (textContent) {
            const lastSeg = currentGroup.segments[currentGroup.segments.length - 1];
            if (lastSeg && lastSeg.type === 'text' && typeof lastSeg.content === 'string') {
              lastSeg.content += `\n\n${textContent}`;
            } else {
              currentGroup.segments.push({ type: 'text', content: textContent });
            }
          }
        }

        if (msg.tool_calls && msg.tool_calls.length > 0) {
          const newCalls = msg.tool_calls.map((tc) => ({ call: tc }));
          const lastSeg = currentGroup.segments[currentGroup.segments.length - 1];
          if (lastSeg && lastSeg.type === 'tools') {
            lastSeg.toolCalls!.push(...newCalls);
          } else {
            currentGroup.segments.push({ type: 'tools', toolCalls: newCalls });
          }
          if (!currentGroup.toolCalls) currentGroup.toolCalls = [];
          currentGroup.toolCalls.push(...newCalls);
        }

        if (!currentGroup.thinking && msg.thinking) currentGroup.thinking = msg.thinking;
        if (!currentGroup.thinkingDuration && msg.thinkingDuration) {
          currentGroup.thinkingDuration = msg.thinkingDuration;
        }
        if (Array.isArray(msg.agentActions) && msg.agentActions.length > 0) {
          const byId = new Map((currentGroup.agentActions || []).map((a) => [a.id, a]));
          for (const action of msg.agentActions) byId.set(action.id, action);
          currentGroup.agentActions = Array.from(byId.values());
        }
        if (!currentGroup.createdAt && msg.createdAt) currentGroup.createdAt = msg.createdAt;
      } else {
        if (currentGroup) groups.push(currentGroup);

        const segments: AssistantSegment[] = [];
        if (msg.content) segments.push({ type: 'text', content: msg.content });
        if (msg.tool_calls && msg.tool_calls.length > 0) {
          segments.push({ type: 'tools', toolCalls: msg.tool_calls.map((tc) => ({ call: tc })) });
        }

        currentGroup = {
          role: 'assistant',
          content: msg.content,
          thinking: msg.thinking,
          thinkingDuration: msg.thinkingDuration,
          agentActions: Array.isArray(msg.agentActions) ? msg.agentActions : undefined,
          createdAt: msg.createdAt,
          toolCalls: msg.tool_calls?.map((tc) => ({ call: tc })),
          segments,
        };
      }
    } else if (msg.role === 'tool') {
      if (currentGroup) {
        const output =
          typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content) || '';

        if (currentGroup.toolCalls) {
          const index = currentGroup.toolCalls.findIndex((tc) => tc.call.id === msg.tool_call_id);
          if (index !== -1) currentGroup.toolCalls[index].result = output;
        }

        if (currentGroup.segments) {
          for (const seg of currentGroup.segments) {
            if (seg.type === 'tools' && seg.toolCalls) {
              const tc = seg.toolCalls.find((entry) => entry.call.id === msg.tool_call_id);
              if (tc) {
                tc.result = output;
                break;
              }
            }
          }
        }
      }
    }
  }

  if (currentGroup) groups.push(currentGroup);
  return groups;
}

/** Chat.tsx:isSystemProcessingText — suppresses Syte queue noise. */
const SYSTEM_PROCESSING_PATTERNS = [
  'accepted the durable request',
  'cloud agent accepted',
  'durable request',
  'accepted',
  'processing',
];

export function isSystemProcessingText(text: string | undefined | null): boolean {
  if (!text) return false;
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;
  return SYSTEM_PROCESSING_PATTERNS.some((pattern) => normalized === pattern || normalized.includes(pattern));
}
