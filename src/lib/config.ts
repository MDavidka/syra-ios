import Constants from 'expo-constants';

/**
 * The iOS app is a client for the same deployed Sycord backend the web Syra
 * shell talks to, so every path in `src/lib/api.ts` / `projectAgent.ts` is the
 * exact path used on the web, just prefixed with this origin.
 */
const FALLBACK_BASE_URL = 'https://sycord.com';

function readExtra(): string | undefined {
  const extra = Constants.expoConfig?.extra as Record<string, unknown> | undefined;
  const value = extra?.syraBaseUrl;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

let overrideBaseUrl: string | null = null;

export function getBaseUrl(): string {
  return (overrideBaseUrl || readExtra() || FALLBACK_BASE_URL).replace(/\/+$/, '');
}

/** Lets the user point the app at a staging host from the sign-in sheet. */
export function setBaseUrl(url: string | null) {
  overrideBaseUrl = url && url.trim() ? url.trim().replace(/\/+$/, '') : null;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${getBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

export const STORAGE_KEYS = {
  projectId: 'syra.projectId',
  projectName: 'syra.projectName',
  baseUrl: 'syra.baseUrl',
  model: 'syra.selectedModel',
} as const;

/** Fallback profiles from glovix/lib/ai.ts when /api/ai/models is unavailable. */
export const FALLBACK_MODEL_PROFILES = ['syra-nano', 'syra-base', 'syra-havy', 'syra-ultra'];

export const DEFAULT_MODEL_PROFILE = 'syra-base';
