# Syra for iOS

An Expo (SDK 57) app that is **only Syra** — the Sycord coding agent chat, ported
from the web build in [`MDavidka/Sycord-pages`](https://github.com/MDavidka/Sycord-pages).
No dashboard, no sidebar, no workbench, no preview pane: the app opens straight
into the agent, exactly like the embedded shell the web renders at
`/dashboard/sites/[id]/syra`.

It talks to the **same deployed backend** over HTTPS, so the agent, its tools,
its durable sessions and its chat history are shared with the website.

## Run it

```bash
npm install
npx expo start --ios          # Expo Go or a dev client
```

All the native modules used (WebView, Blur, SVG, MaskedView, ImagePicker,
DocumentPicker, AsyncStorage) ship with Expo Go, so no custom build is required
for development. For a store build use `eas build -p ios`.

The backend host defaults to `https://sycord.com` (`expo.extra.syraBaseUrl` in
`app.json`) and can be changed at runtime from the account sheet — handy for
staging.

### Signing in

Every Sycord API route the chat uses authenticates with the NextAuth session
cookie (`getServerSession(authOptions)` server-side); there is no bearer-token
path. So the app signs in through a `WebView` with `sharedCookiesEnabled`, which
writes the session cookie into the shared iOS cookie store that React Native's
`fetch`/`XHR` also read. After that every request — including the SSE stream and
the screenshot proxy — is authenticated the same way the browser is.

On first launch: sign in → pick one of your websites → chat. The selection is
remembered (`AsyncStorage`), because Syra is always scoped to one project
(`chatId === project_<projectId>`).

## What was ported, and from where

| iOS | Ported from (web) |
| --- | --- |
| `src/lib/projectAgent.ts` | `glovix/lib/project-agent.ts` — submit, SSE hot path, Turso poll, event normalizer, resume, questions |
| `src/lib/sse.ts` | `parseSseBlock` + the `fetch`-stream reader (rewritten on XHR, see below) |
| `src/lib/api.ts` | `glovix/lib/api.ts`, `glovix/lib/ai.ts` — chat load/save, projects, models |
| `src/hooks/useAgentRun.ts` | `Chat.tsx` `triggerProjectAgentResponse`, the resume effect, `handleStop` |
| `src/store/index.ts` | `glovix/store/index.ts` slices + `Chat.tsx` action/thinking/question state |
| `src/lib/grouping.ts` | `Chat.tsx` `groupedMessages` |
| `src/lib/actions.ts` | `ActionsList.tsx` classification/grouping/labels + `tool-registry.ts` + `tool-group.tsx` helpers |
| `src/lib/displayName.ts` | `Chat.tsx` `shortFilePath` / `getActionDisplayName` |
| `src/lib/markdown.ts`, `components/Markdown.tsx`, `components/CodeBlock.tsx` | `agent-elements/markdown.tsx` + the code-block CSS in `agent-ui.css` |
| `src/components/ActionsList.tsx`, `ToolRow`, `ToolGroup`, `PlanTool`, `SubagentTool`, `SearchTool`, `ScreenshotCard` | `glovix/components/ActionsList.tsx` + `agent-elements/tools/*` |
| `src/components/Composer.tsx`, `ModelSelector.tsx`, `SlashMenu.tsx` | the composer region of `Chat.tsx` (3125-3448) |
| `src/components/SyraHeader.tsx` | the embedded header of `Chat.tsx` (2834-2907), progressive blur included |
| `src/components/AgentQuestionCard.tsx` | `glovix/components/AgentQuestionCard.tsx` |
| `src/components/ThinkingBlock.tsx`, `MessageMetaFooter.tsx` | the local components of the same names in `Chat.tsx` |
| `src/theme.ts` | the hard-coded shell palette in `Chat.tsx` **and** the `--an-*` tokens in `agent-ui.css` |

The wire protocol is unchanged:

1. `POST /api/projects/{id}/agent` `{ message, modelProfile, afterSession }` → `{ request_id, turso_session_id }`
2. `GET /api/workspace/sycord/agent-activity?live=1&since_id=…` (SSE — token/thinking deltas)
3. `GET /api/workspace/sycord/agent-session?sessionId=…&since_id=…` (durable poll, terminal status)
4. `GET|PUT /api/projects/{id}/chat` for history, `…/agent/questions/{id}/answer`, `…/agent/interrupt`, `…/agent?resume=1`

Both observers feed one normalizer and dedupe on the durable event id, and the
poll cadence (350ms → 900ms → 2s, 10-minute ceiling, 8 transient retries) is
kept as-is.

## iOS-specific deviations

These are the only intentional differences; everything else is a straight port.

- **SSE transport** — RN's `fetch` cannot stream a response body, so the stream is
  read with `XMLHttpRequest` progressive `responseText` and framed with the same
  `\n\n` / `id:` / `event:` / `data:` rules. Heartbeat (`:`) lines are ignored.
  If the stream fails, the durable Turso poll still carries the whole turn.
- **Shimmers** — `background-clip: text` does not exist in RN, so the tool-row and
  "Thinking..." shimmers are a masked, translating `LinearGradient` with the same
  gradients, sizes (250% / 200%) and durations (1.2s linear / 1.8s ease-in-out).
- **Spiral loader** — the web uses a Lottie spiral; here it is agent-elements' own
  `IconSpinner` geometry (24-viewBox, stroke 3, 20% ring + 90° arc) spinning at 1s.
- **Tool row weight** — `font-[450]` is not expressible in RN; the nearest step
  (500) is used.
- **Header buttons** — the web back button posts `syra-navigate-back` to the hosting
  dashboard. There is no host here, so the same 40px slot opens the website
  switcher and the avatar opens the account sheet. Layout is unchanged.
- **Enter key** — on the web Enter sends and Shift+Enter adds a newline. On iOS the
  return key inserts a newline (there is no Shift) and the send button sends.
- **Slash menu** — `Image upload` and `File upload` map to the native photo and
  document pickers. `Skills`, `MCP`, `Help` and `Credit` opened dashboard library
  panels on the web; those surfaces do not exist in a chat-only app, so the items
  render but no-op.
- **Not ported** — the workbench, file explorer, Monaco editor, xterm terminal,
  WebContainer/Syte preview and deploy. They are the Sycord dashboard around
  Syra, not Syra, and WebContainers cannot run on iOS at all.
- **Background/foreground** — leaving the app saves the chat (the web does this in
  its unmount cleanup) and returning re-attaches to any open durable turn via
  `?resume=1`, so a long build keeps streaming after the phone locks.

## Verification

- `npm run typecheck` — clean.
- `npm run bundle:ios` — Metro bundles the iOS entry (2553 modules).
- The pure logic was exercised against the web behaviour: markdown tokenizing
  (including the `fixNumberedListBreaks` and fence-allow-list passes), action
  classification/grouping/label copy, tool-registry row titles, display-name
  extraction, message grouping into segments, the full `event_type` → event
  mapping, question normalization (type aliases, option shapes, id-less drop),
  screenshot proxy URLs, and the SSE framer (split frames, CRLF, multi-line
  `data:`, heartbeats, HTTP errors).
- Not verified here: rendering on a real device/simulator, and a live round-trip
  against sycord.com (that needs a signed-in session).
