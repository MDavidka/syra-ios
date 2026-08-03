/**
 * Small markdown tokenizer for the chat.
 *
 * The web app renders assistant text with Streamdown (`agent-elements/markdown.tsx`).
 * There is no Streamdown for React Native, so this reproduces the same subset it
 * styles — headings, paragraphs, lists, blockquotes, rules, tables, fenced code
 * and inline bold/italic/code/link/strike — including the two upstream
 * pre-processing passes (`fixNumberedListBreaks`, `normalizeCodeFenceLanguages`).
 */

export type InlineToken = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  strike?: boolean;
  href?: string;
};

export type MdBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; tokens: InlineToken[] }
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'list'; ordered: boolean; start: number; items: InlineToken[][] }
  | { type: 'quote'; tokens: InlineToken[] }
  | { type: 'hr' }
  | { type: 'image'; url: string; alt: string }
  | { type: 'table'; header: InlineToken[][]; rows: InlineToken[][][] };

/** agent-elements/markdown.tsx — fences outside this list are coerced to `text`. */
const ALLOWED_FENCE_LANGUAGES = new Set([
  'bash',
  'diff',
  'html',
  'js',
  'json',
  'jsx',
  'md',
  'markdown',
  'sh',
  'shell',
  'text',
  'ts',
  'tsx',
  'yml',
  'yaml',
]);

export function normalizeCodeFenceLanguages(content: string): string {
  return content.replace(/^([ \t]*)```([^\n`]*)$/gm, (match, indent: string, info: string) => {
    const trimmed = info.trim();
    if (!trimmed) return match;
    const lang = trimmed.split(/\s+/)[0].toLowerCase();
    if (lang === 'mermaid' || ALLOWED_FENCE_LANGUAGES.has(lang)) return `${indent}\`\`\`${lang}`;
    return `${indent}\`\`\`text`;
  });
}

/** Streaming models often emit "1.\n\nItem" — collapse it back to one line. */
export function fixNumberedListBreaks(content: string): string {
  return content.replace(/^([ \t]*\d+\.)\s*\n\s*\n/gm, '$1 ');
}

/** Chat.tsx strips `[SYSTEM] …` lines before rendering. */
export function stripSystemLines(content: string): string {
  return content
    .split('\n')
    .filter((line) => !/^\[SYSTEM\]\s?/.test(line.trim()))
    .join('\n');
}

export function preprocessMarkdown(content: string): string {
  return fixNumberedListBreaks(normalizeCodeFenceLanguages(stripSystemLines(content)));
}

const IMAGE_ONLY = /^!\[([^\]]*)\]\(([^)\s]+)[^)]*\)$/;

export function parseMarkdown(raw: string): MdBlock[] {
  const content = preprocessMarkdown(raw ?? '');
  const lines = content.split('\n');
  const blocks: MdBlock[] = [];
  let index = 0;

  const flushParagraph = (buffer: string[]) => {
    const text = buffer.join('\n').trim();
    if (!text) return;
    const imageMatch = text.match(IMAGE_ONLY);
    if (imageMatch) {
      blocks.push({ type: 'image', alt: imageMatch[1], url: imageMatch[2] });
      return;
    }
    blocks.push({ type: 'paragraph', tokens: parseInline(text) });
  };

  let paragraph: string[] = [];

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    // fenced code
    const fence = trimmed.match(/^```(.*)$/);
    if (fence) {
      flushParagraph(paragraph);
      paragraph = [];
      const lang = fence[1].trim().split(/\s+/)[0] || 'text';
      const codeLines: string[] = [];
      index++;
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        codeLines.push(lines[index]);
        index++;
      }
      index++; // consume closing fence
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    if (!trimmed) {
      flushParagraph(paragraph);
      paragraph = [];
      index++;
      continue;
    }

    // horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph(paragraph);
      paragraph = [];
      blocks.push({ type: 'hr' });
      index++;
      continue;
    }

    // heading
    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph(paragraph);
      paragraph = [];
      const level = Math.min(4, heading[1].length) as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, tokens: parseInline(heading[2].trim()) });
      index++;
      continue;
    }

    // table (header row + separator)
    if (trimmed.startsWith('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      flushParagraph(paragraph);
      paragraph = [];
      const header = splitTableRow(trimmed).map(parseInline);
      index += 2;
      const rows: InlineToken[][][] = [];
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[index].trim()).map(parseInline));
        index++;
      }
      blocks.push({ type: 'table', header, rows });
      continue;
    }

    // blockquote
    if (trimmed.startsWith('>')) {
      flushParagraph(paragraph);
      paragraph = [];
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('>')) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/, ''));
        index++;
      }
      blocks.push({ type: 'quote', tokens: parseInline(quoteLines.join('\n')) });
      continue;
    }

    // lists
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    const ordered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (bullet || ordered) {
      flushParagraph(paragraph);
      paragraph = [];
      const isOrdered = !!ordered;
      const start = ordered ? parseInt(ordered[1], 10) || 1 : 1;
      const items: InlineToken[][] = [];
      let itemBuffer: string[] = [];

      const pushItem = () => {
        const text = itemBuffer.join(' ').trim();
        if (text) items.push(parseInline(text));
        itemBuffer = [];
      };

      while (index < lines.length) {
        const current = lines[index];
        const currentTrimmed = current.trim();
        const nextBullet = current.match(/^\s*[-*+]\s+(.*)$/);
        const nextOrdered = current.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (isOrdered ? nextOrdered : nextBullet) {
          pushItem();
          itemBuffer.push((isOrdered ? nextOrdered![2] : nextBullet![1]).trim());
          index++;
          continue;
        }
        // lazy continuation line belonging to the current item
        if (currentTrimmed && !nextBullet && !nextOrdered && /^\s{2,}\S/.test(current)) {
          itemBuffer.push(currentTrimmed);
          index++;
          continue;
        }
        break;
      }
      pushItem();
      blocks.push({ type: 'list', ordered: isOrdered, start, items });
      continue;
    }

    paragraph.push(line);
    index++;
  }

  flushParagraph(paragraph);
  return blocks;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

const INLINE_PATTERN =
  /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(~~[^~]+~~)|(\*[^*\n]+\*)|(_[^_\n]+_)|(!?\[[^\]]*\]\([^)\s]+[^)]*\))/;

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let rest = text;

  while (rest.length > 0) {
    const match = rest.match(INLINE_PATTERN);
    if (!match || match.index === undefined) {
      tokens.push({ text: rest });
      break;
    }
    if (match.index > 0) tokens.push({ text: rest.slice(0, match.index) });
    const raw = match[0];

    if (raw.startsWith('`')) {
      tokens.push({ text: raw.slice(1, -1), code: true });
    } else if (raw.startsWith('**') || raw.startsWith('__')) {
      tokens.push(...parseInline(raw.slice(2, -2)).map((t) => ({ ...t, bold: true })));
    } else if (raw.startsWith('~~')) {
      tokens.push(...parseInline(raw.slice(2, -2)).map((t) => ({ ...t, strike: true })));
    } else if (raw.startsWith('[') || raw.startsWith('![')) {
      const link = raw.match(/^!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)$/);
      if (link) {
        const label = link[1] || link[2];
        tokens.push({ text: label, href: link[2] });
      } else {
        tokens.push({ text: raw });
      }
    } else {
      tokens.push(...parseInline(raw.slice(1, -1)).map((t) => ({ ...t, italic: true })));
    }

    rest = rest.slice(match.index + raw.length);
  }

  return tokens.filter((token) => token.text !== '');
}

/** Number of `\n\n`-separated blocks — drives "Thought N times" on the web. */
export function countThoughtBlocks(thinking: string): number {
  return thinking
    .split('\n\n')
    .map((part) => part.trim())
    .filter(Boolean).length;
}
