import { Platform } from 'react-native';

/**
 * Design tokens copied 1:1 from the Sycord web build so the iOS app is a
 * pixel-faithful port of the Syra chat shell.
 *
 * Two layers exist on the web and both are reproduced here:
 *  - the shell palette that is hard-coded in `glovix/components/Chat.tsx`
 *    (#18191B page, #1c1d1f composer, #2a2b2e borders …)
 *  - the `--an-*` agent-elements token layer from
 *    `components/agent-elements/agent-ui.css` (#0a0a0a / #141414 tool cards)
 * The subtle contrast between the two is intentional upstream — keep both.
 */
export const colors = {
  /* ── shell ─────────────────────────────────────────────────────────── */
  bg: '#18191B',
  surface: '#1c1d1f',
  surfaceRaised: '#1a1b1e',
  border: '#2a2b2e',
  borderFocus: '#3a3b3e',
  inputText: '#e5e5e5',
  placeholder: '#6b6c6f',
  muted: '#9a9b9e',
  mutedStrong: '#c5c6c9',
  dim: '#666',
  modelMenu: '#1a1a1b',
  docChip: '#1f1f1f',
  attachment: '#1a1a1a',
  questionInput: '#141516',
  mcpBorder: '#4a4b4e',

  accent: '#60a5fa', // blue-400
  accent500: '#3b82f6',
  question: '#4A90E2',
  danger: '#ef4444',
  dangerText: '#f87171',
  success: '#22c55e',
  warning: '#f59e0b',

  /* shadcn muted-foreground — oklch(0.708 0 0) */
  mutedForeground: '#a1a1aa',

  /* alpha ramps used for bubbles / hover / hairlines */
  white: '#ffffff',
  white90: 'rgba(255,255,255,0.90)',
  white85: 'rgba(255,255,255,0.85)',
  white80: 'rgba(255,255,255,0.80)',
  white75: 'rgba(255,255,255,0.75)',
  white65: 'rgba(255,255,255,0.65)',
  white60: 'rgba(255,255,255,0.60)',
  white55: 'rgba(255,255,255,0.55)',
  white35: 'rgba(255,255,255,0.35)',
  white30: 'rgba(255,255,255,0.30)',
  white20: 'rgba(255,255,255,0.20)',
  white15: 'rgba(255,255,255,0.15)',
  white10: 'rgba(255,255,255,0.10)',
  white08: 'rgba(255,255,255,0.08)',
  white06: 'rgba(255,255,255,0.06)',
  white04: 'rgba(255,255,255,0.04)',
  white035: 'rgba(255,255,255,0.035)',
  white03: 'rgba(255,255,255,0.03)',
  white02: 'rgba(255,255,255,0.02)',

  /* ── agent-elements (--an-*) ───────────────────────────────────────── */
  an: {
    background: '#0a0a0a',
    backgroundSecondary: '#242424',
    backgroundTertiary: '#141414',
    foreground: '#fafafa',
    foreground80: 'rgba(250,250,250,0.8)',
    foreground70: 'rgba(250,250,250,0.7)',
    foregroundMuted: '#8c8c8c',
    foregroundMuted60: 'rgba(140,140,140,0.6)',
    foregroundSubtle: '#71717a',
    borderColor: '#2a2a2a',
    primary: '#60a5fa',
    toolBackground: '#141414',
    toolBorderColor: '#2a2a2a',
    toolColor: '#fafafa',
    toolColorMuted: '#8c8c8c',
    codeBackground: '#0a0a0a',
    codeColor: '#d4d4d4',
    sendButtonColor: '#0a0a0a',
    diffAddedText: '#4ade80',
    diffRemovedText: '#f87171',
  },
} as const;

/** `--an-border-radius: 16px` and friends. */
export const radii = {
  message: 16,
  tool: 10,
  composer: 28,
  card: 22,
  lg: 12,
  md: 8,
  sm: 6,
  xs: 4,
  pill: 999,
} as const;

export const layout = {
  /** `max-w-[760px]` on the message list, `max-w-[720px]` on the composer. */
  maxContentWidth: 760,
  maxComposerWidth: 720,
  /** `h-14` embedded header bar. */
  headerHeight: 56,
  /** `paddingTop: calc(env(safe-area-inset-top) + 4.75rem)` */
  listTopOffset: 76,
  /** Assumed nested tool row height in tool-group.tsx. */
  toolRowHeight: 28,
} as const;

export const fonts = {
  sans: Platform.select({ ios: 'System', default: 'System' }) as string,
  /** glovix.css: 'JetBrains Mono', 'Fira Code', 'Consolas', monospace */
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
};

/** Durations/easing pulled from glovix.css + agent-elements. */
export const motion = {
  fadeInUp: 400,
  fadeIn: 300,
  collapse: 150,
  /** `.shimmer` — shimmer-sweep 1.8s ease-in-out infinite */
  markerShimmer: 1800,
  /** `TextShimmer duration={1.2}` on tool rows */
  toolShimmer: 1200,
  /** tool-group.tsx staggered nested reveal */
  nestedReveal: 450,
  /** tool-group.tsx delay before the panel opens */
  groupOpenDelay: 60,
  tick: 1000,
  copyConfirm: 1500,
} as const;
