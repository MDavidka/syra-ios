import { absoluteUrl } from './config';

/**
 * Every Sycord route the chat uses authenticates with the NextAuth session
 * cookie (`getServerSession(authOptions)` server-side). On iOS the cookie is
 * established by the sign-in WebView with `sharedCookiesEnabled`, which stores
 * it in the shared NSHTTPCookieStorage that RN's fetch/XHR also use — so we
 * only have to make sure credentials are included.
 */
export class HttpError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

export type ApiInit = RequestInit & { signal?: AbortSignal };

export async function apiFetch(path: string, init: ApiInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (method !== 'GET' && method !== 'HEAD' && init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  return fetch(absoluteUrl(path), {
    ...init,
    method,
    headers,
    credentials: 'include',
  });
}

/** Mirrors `fetchJson` in glovix/lib/project-agent.ts. */
export async function fetchJson<T>(path: string, init: ApiInit = {}): Promise<T> {
  const response = await apiFetch(path, init);
  const body = (await response.json().catch(() => null)) as
    | (T & { message?: string; error?: string })
    | null;
  if (!response.ok) {
    throw new HttpError(
      body?.message || body?.error || `Request failed (HTTP ${response.status}).`,
      response.status,
      body,
    );
  }
  return (body || {}) as T;
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof HttpError && error.status === 401;
}

/** glovix/lib/project-agent.ts:isTransientNetworkError */
export function isTransientNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if ((error as { name?: string }).name === 'AbortError') return false;
  const message = String((error as { message?: string }).message || error).toLowerCase();
  return (
    message.includes('load failed') ||
    message.includes('failed to fetch') ||
    message.includes('network') ||
    message.includes('fetch failed') ||
    message.includes('networkerror') ||
    message.includes('timeout') ||
    message.includes('the internet connection appears to be offline') ||
    message.includes('connection')
  );
}

export class AbortError extends Error {
  constructor() {
    super('Aborted');
    this.name = 'AbortError';
  }
}

export function isAbortError(error: unknown): boolean {
  return !!error && (error as { name?: string }).name === 'AbortError';
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AbortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AbortError());
    };
    signal?.addEventListener('abort', onAbort);
  });
}
