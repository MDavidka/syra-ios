import { absoluteUrl } from './config';
import { AbortError } from './http';

/**
 * Minimal SSE reader for React Native.
 *
 * `fetch` in RN cannot stream a response body, so we use XHR and parse the
 * incrementally growing `responseText` with exactly the same block splitting the
 * web client uses (`parseSseBlock` in glovix/lib/project-agent.ts): blocks are
 * separated by a blank line, `id:` / `event:` / `data:` fields are collected and
 * lines starting with `:` are heartbeats to ignore.
 */
export type SseRawEvent = {
  id: number;
  event: string;
  data: string;
};

export type SseHandle = { close: () => void };

export function openSse(
  path: string,
  options: {
    signal?: AbortSignal;
    onEvent: (event: SseRawEvent) => void;
    onError?: (error: Error) => void;
    onOpen?: () => void;
    onClose?: () => void;
  },
): SseHandle {
  const xhr = new XMLHttpRequest();
  let offset = 0;
  let buffer = '';
  let closed = false;
  let opened = false;

  const finish = (error?: Error) => {
    if (closed) return;
    closed = true;
    options.signal?.removeEventListener('abort', onAbort);
    try {
      xhr.abort();
    } catch {
      /* ignore */
    }
    if (error) options.onError?.(error);
    else options.onClose?.();
  };

  const onAbort = () => finish(new AbortError());

  const drain = () => {
    const text = xhr.responseText || '';
    if (text.length <= offset) return;
    buffer += text.slice(offset);
    offset = text.length;

    // SSE frames are separated by a blank line. Handle CRLF too.
    let splitAt = findBlockEnd(buffer);
    while (splitAt) {
      const block = buffer.slice(0, splitAt.index);
      buffer = buffer.slice(splitAt.index + splitAt.length);
      const parsed = parseBlock(block);
      if (parsed) options.onEvent(parsed);
      if (closed) return;
      splitAt = findBlockEnd(buffer);
    }
  };

  xhr.open('GET', absoluteUrl(path), true);
  xhr.setRequestHeader('Accept', 'text/event-stream');
  xhr.setRequestHeader('Cache-Control', 'no-cache');
  xhr.withCredentials = true;

  xhr.onreadystatechange = () => {
    if (closed) return;
    if (xhr.readyState === 2 && !opened) {
      opened = true;
      if (xhr.status && xhr.status >= 400) {
        finish(new Error(`Agent activity stream failed (HTTP ${xhr.status}).`));
        return;
      }
      options.onOpen?.();
    }
    if (xhr.readyState === 3) drain();
    if (xhr.readyState === 4) {
      drain();
      if (xhr.status && xhr.status >= 400) {
        finish(new Error(`Agent activity stream failed (HTTP ${xhr.status}).`));
      } else {
        finish();
      }
    }
  };
  xhr.onerror = () => finish(new Error('Agent activity stream connection failed.'));
  xhr.ontimeout = () => finish(new Error('Agent activity stream timed out.'));

  options.signal?.addEventListener('abort', onAbort);
  if (options.signal?.aborted) {
    finish(new AbortError());
    return { close: () => undefined };
  }

  try {
    xhr.send(null);
  } catch (error) {
    finish(error instanceof Error ? error : new Error('Failed to open agent activity stream.'));
  }

  return { close: () => finish() };
}

function findBlockEnd(buffer: string): { index: number; length: number } | null {
  const lf = buffer.indexOf('\n\n');
  const crlf = buffer.indexOf('\r\n\r\n');
  if (lf === -1 && crlf === -1) return null;
  if (crlf !== -1 && (lf === -1 || crlf < lf)) return { index: crlf, length: 4 };
  return { index: lf, length: 2 };
}

function parseBlock(block: string): SseRawEvent | null {
  const lines = block.split(/\r?\n/);
  let event = '';
  let data = '';
  let id = 0;
  for (const line of lines) {
    if (!line || line.startsWith(':')) continue; // heartbeat / comment
    if (line.startsWith('id:')) {
      id = parseInt(line.slice(3).trim(), 10) || id;
    } else if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      data += (data ? '\n' : '') + line.slice(5).replace(/^ /, '');
    }
  }
  if (!data) return null;
  return { id, event, data };
}
