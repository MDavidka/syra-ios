import { apiFetch, fetchJson } from './http';
import type { Message, ModelChoice, SycordProject } from './types';

/**
 * Persistence + lookup endpoints, ported from `glovix/lib/api.ts` and
 * `glovix/lib/ai.ts`. Chat ids follow the web convention `project_<projectId>`.
 */

export function embeddedChatId(projectId: string): string {
  return `project_${projectId}`;
}

/** Web parity: replace oversized data URLs before saving. */
function sanitizeMessagesForSave(messages: Message[]): Message[] {
  const replacer = (_key: string, value: unknown) => {
    if (typeof value === 'string' && value.startsWith('data:') && value.length > 32_000) {
      return '[large attachment omitted from save]';
    }
    if (
      value &&
      typeof value === 'object' &&
      'image_url' in (value as object) &&
      typeof (value as { image_url?: { url?: string } }).image_url?.url === 'string'
    ) {
      const url = (value as { image_url: { url: string } }).image_url.url;
      if (url.startsWith('data:') && url.length > 32_000) {
        return { ...(value as object), image_url: { url: '[large image omitted from save]' } };
      }
    }
    return value;
  };
  try {
    return JSON.parse(JSON.stringify(messages, replacer)) as Message[];
  } catch {
    return messages;
  }
}

/** GET /api/projects/{id}/chat */
export async function getChatMessages(
  projectId: string,
): Promise<{ messages: Message[]; title?: string }> {
  try {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/chat`);
    if (!res.ok) return { messages: [] };
    const data = (await res.json()) as { messages?: Message[]; title?: string };
    return {
      messages: Array.isArray(data?.messages) ? data.messages : [],
      title: data?.title,
    };
  } catch (error) {
    console.warn('[api] Failed to load chat:', (error as Error)?.message);
    return { messages: [] };
  }
}

/** PUT /api/projects/{id}/chat */
export async function saveChatMessages(
  projectId: string,
  messages: Message[],
): Promise<{ success: boolean }> {
  try {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
      method: 'PUT',
      body: JSON.stringify({ messages: sanitizeMessagesForSave(messages) }),
    });
    return { success: res.ok };
  } catch (error) {
    console.warn('[api] Failed to save chat:', (error as Error)?.message);
    return { success: false };
  }
}

/** GET /api/projects — the user's websites, newest first. */
export async function fetchProjects(signal?: AbortSignal): Promise<SycordProject[]> {
  const data = await fetchJson<SycordProject[] | { message?: string }>('/api/projects', {
    signal,
    cache: 'no-store',
  });
  return Array.isArray(data) ? data : [];
}

/** GET /api/ai/models → ModelChoice[] (glovix/lib/ai.ts:fetchAvailableModelChoices). */
export async function fetchAvailableModelChoices(signal?: AbortSignal): Promise<ModelChoice[]> {
  const body = await fetchJson<{ models?: Array<{ id: string; profile: string; name: string }> }>(
    '/api/ai/models',
    { signal, cache: 'no-store' },
  );
  if (!Array.isArray(body?.models)) throw new Error('Sycord returned an invalid model list.');
  return body.models.map((model) => {
    const apiModel = model.name || model.profile;
    return {
      id: model.id || model.profile,
      // The profile is what the agent API expects as `modelProfile`.
      label: model.profile,
      subtitle: model.profile,
      modelType: model.profile,
      apiModel,
      iconAlt: model.name || model.profile,
    };
  });
}

/** GET /api/user/status — also the cheapest way to confirm the session cookie. */
export async function fetchUserStatus(signal?: AbortSignal): Promise<{
  isBlocked: boolean;
  subscription: string;
  isPremium: boolean;
}> {
  return fetchJson('/api/user/status', { signal, cache: 'no-store' });
}
