import type { StreamingAction } from './types';

/**
 * Ported from `glovix/components/ActionsList.tsx` and
 * `components/agent-elements/tools/{tool-registry,tool-group}.ts(x)`.
 *
 * All classification, grouping, label copy and row titles are byte-identical to
 * the web build so the timeline reads the same on iOS.
 */

export type ActionKind =
  | 'thinking'
  | 'search'
  | 'read'
  | 'edit'
  | 'command'
  | 'install'
  | 'validate'
  | 'preview'
  | 'service'
  | 'screenshot'
  | 'plan'
  | 'subagent';

export interface ActionGroup {
  kind: ActionKind;
  actions: StreamingAction[];
}

const FILE_TOOL_NAMES = new Set([
  'createfile',
  'write_file',
  'writefile',
  'editfile',
  'edit_file',
  'apply_patch',
  'patch',
  'readfile',
  'read_file',
  'readmultiplefiles',
  'read_multiple_files',
  'deletefile',
  'delete_file',
  'renamefile',
  'rename_file',
  'batchcreatefiles',
  'file_created',
  'file_modified',
  'file_deleted',
  'file_read',
  'file_changed',
]);

const GROUPABLE_KINDS: ActionKind[] = [
  'thinking',
  'read',
  'edit',
  'command',
  'install',
  'validate',
  'search',
];

export function parseArgs(args: unknown): Record<string, any> {
  if (!args) return {};
  if (typeof args === 'object') return args as Record<string, any>;
  if (typeof args !== 'string') return {};
  try {
    const parsed = JSON.parse(args);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function classifyAction(action: StreamingAction): ActionKind {
  const name = action.toolName.toLowerCase();
  const args = parseArgs(action.args);
  const command = String(args.command || action.displayName || '').toLowerCase();

  if (name.includes('screenshot') || (action.screenshots && action.screenshots.length > 0))
    return 'screenshot';
  if (
    name === 'subagent' ||
    name.includes('subagent') ||
    action.subagentTaskId ||
    action.nestedActions?.length
  )
    return 'subagent';
  if (name === 'planning' || name === 'update_plan' || name === 'plan' || name.includes('planwrite'))
    return 'plan';
  if (name.includes('think')) return 'thinking';
  if (
    name.includes('grep') ||
    name.includes('search') ||
    name === 'file_search' ||
    name.includes('listfiles') ||
    name.includes('list_files')
  )
    return 'search';
  if (name.includes('read') || name === 'file_read') return 'read';
  if (
    FILE_TOOL_NAMES.has(name) ||
    name.includes('write') ||
    name.includes('edit') ||
    name.includes('patch') ||
    name.startsWith('file_')
  )
    return 'edit';
  if (
    name.includes('preview') ||
    name.includes('browser') ||
    name === 'startpreview' ||
    /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(dev|start|serve)\b/.test(command)
  )
    return 'preview';
  if (/\b(npm|pnpm|yarn|bun)\s+(install|add)\b|\bpip\s+install\b/.test(command)) return 'install';
  if (
    name.includes('typecheck') ||
    name.includes('lint') ||
    name.includes('geterrors') ||
    /\b(test|lint|typecheck|tsc)\b/.test(command)
  )
    return 'validate';
  if (
    name.includes('command') ||
    name === 'bash' ||
    name === 'shell' ||
    name === 'terminal' ||
    name === 'command_run' ||
    name === 'command_output' ||
    name === 'run_command'
  )
    return 'command';
  return 'service';
}

export function groupActions(actions: StreamingAction[]): ActionGroup[] {
  const groups: ActionGroup[] = [];
  for (const action of actions) {
    const kind = classifyAction(action);
    const previous = groups[groups.length - 1];
    if (previous && previous.kind === kind && GROUPABLE_KINDS.includes(kind)) {
      previous.actions.push(action);
    } else {
      groups.push({ kind, actions: [action] });
    }
  }
  return groups;
}

export function getFilePaths(action: StreamingAction): string[] {
  const args = parseArgs(action.args);
  const directPath = args.path || args.file || args.filePath || args.file_path || args.filename;
  if (directPath) return [String(directPath)];
  if (Array.isArray(args.paths)) return args.paths.map(String);
  if (Array.isArray(args.files)) {
    return args.files
      .map((file: any) => (typeof file === 'string' ? file : file?.path))
      .filter(Boolean);
  }
  if (args.oldPath) return [`${args.oldPath} → ${args.newPath || ''}`.trim()];
  if (FILE_TOOL_NAMES.has(action.toolName.toLowerCase()) && action.displayName)
    return [action.displayName];
  return [];
}

export function displayFileName(path: string): string {
  return path
    .split(' → ')
    .map((part) => part.split('/').filter(Boolean).pop() || part)
    .join(' → ');
}

export function getCommand(action: StreamingAction): string {
  const args = parseArgs(action.args);
  return String(args.command || args.cmd || action.displayName || action.toolName || '');
}

export function getSearchTerm(action: StreamingAction): string {
  const args = parseArgs(action.args);
  return String(args.query || args.pattern || args.grep || args.search || action.displayName || '');
}

export function getThinkingText(action: StreamingAction): string {
  if (action.result) return String(action.result);
  const args = parseArgs(action.args);
  return String(args.notes || args.thought || args.text || action.displayName || '');
}

export type PartState =
  | 'output-error'
  | 'output-available'
  | 'input-streaming'
  | 'input-available';

export function partState(action: StreamingAction): PartState {
  if (action.status === 'error') return 'output-error';
  if (action.status === 'done') return 'output-available';
  if (action.status === 'running') return 'input-streaming';
  return 'input-available';
}

export type ToolPartType =
  | 'tool-Read'
  | 'tool-Write'
  | 'tool-Edit'
  | 'tool-Grep'
  | 'tool-WebSearch'
  | 'tool-Bash'
  | 'tool-Thinking'
  | 'tool-Agent'
  | 'tool-Skill';

export interface ToolPart {
  id?: string;
  toolCallId?: string;
  type: ToolPartType;
  state: PartState;
  startedAt?: number;
  input: Record<string, any>;
  output?: Record<string, any>;
}

export interface SearchResult {
  source: 'web';
  title: string;
  date: string;
}

export function normalizeSearchResults(action: StreamingAction): SearchResult[] {
  const args = parseArgs(action.args);
  const raw = args.results || args.matches || args.files;
  if (Array.isArray(raw)) {
    return raw.map((item: any, index: number) => {
      if (typeof item === 'string') return { source: 'web' as const, title: item, date: '' };
      return {
        source: 'web' as const,
        title: String(item?.title || item?.path || item?.file || item?.url || `Result ${index + 1}`),
        date: String(item?.date || item?.path || ''),
      };
    });
  }
  const paths = getFilePaths(action);
  if (paths.length > 0)
    return paths.map((path) => ({ source: 'web' as const, title: displayFileName(path), date: path }));
  if (action.result) {
    return action.result
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((line) => ({ source: 'web' as const, title: line, date: '' }));
  }
  return [];
}

export function actionToNestedPart(action: StreamingAction): ToolPart {
  const kind = classifyAction(action);
  const args = parseArgs(action.args);
  const paths = getFilePaths(action);
  const filePath = paths[0] || '';
  const base = {
    id: action.id,
    toolCallId: action.toolCallId || action.id,
    state: partState(action),
    startedAt: action.startedAt,
    output: action.result
      ? { result: action.result, success: action.status !== 'error' }
      : action.status === 'done'
        ? { success: true }
        : undefined,
  };

  if (kind === 'read') {
    return { ...base, type: 'tool-Read', input: { file_path: filePath, ...args } };
  }
  if (kind === 'edit') {
    const isCreate = /create|write|file_created/i.test(action.toolName);
    return {
      ...base,
      type: isCreate ? 'tool-Write' : 'tool-Edit',
      input: {
        file_path: filePath,
        old_string: args.old_text || args.old_string || '',
        new_string: args.new_text || args.new_string || args.content || '',
        ...args,
      },
    };
  }
  if (kind === 'search') {
    const results = normalizeSearchResults(action);
    return {
      ...base,
      type: /web/i.test(action.toolName) ? 'tool-WebSearch' : 'tool-Grep',
      input: {
        pattern: getSearchTerm(action),
        query: getSearchTerm(action),
        path: args.path,
        ...args,
      },
      output: { results, numFiles: results.length },
    };
  }
  if (kind === 'command' || kind === 'install' || kind === 'validate' || kind === 'preview') {
    return {
      ...base,
      type: 'tool-Bash',
      input: { command: getCommand(action), ...args },
      output: action.result ? { result: action.result } : base.output,
    };
  }
  if (kind === 'thinking') {
    return { ...base, type: 'tool-Thinking', input: { thought: getThinkingText(action) } };
  }
  if (kind === 'subagent') {
    return {
      ...base,
      type: 'tool-Agent',
      input: {
        description: action.displayName || 'Subagent',
        subagent_type: action.subagentTaskId || args.profile || 'syra-subagent',
        ...args,
      },
    };
  }
  return {
    ...base,
    type: 'tool-Skill',
    input: { skill: action.displayName || action.toolName, ...args },
  };
}

/* ── tool-registry titles/subtitles ──────────────────────────────────── */

function getDisplayPath(filePath: string): string {
  if (!filePath) return '';
  const prefixes = ['/project/sandbox/repo/', '/project/sandbox/', '/project/', '/workspace/'];
  for (const prefix of prefixes) {
    if (filePath.startsWith(prefix)) return filePath.slice(prefix.length);
  }
  const worktreeMatch = filePath.match(/\.21st\/worktrees\/[^/]+\/[^/]+\/(.+)$/);
  if (worktreeMatch) return worktreeMatch[1]!;
  if (filePath.startsWith('/')) {
    const parts = filePath.split('/');
    const rootIndicators = ['apps', 'packages', 'src', 'lib', 'components'];
    const rootIndex = parts.findIndex((p) => rootIndicators.includes(p));
    if (rootIndex > 0) return parts.slice(rootIndex).join('/');
  }
  return filePath;
}

function calculateDiffStats(oldString: string, newString: string) {
  const oldLines = oldString.split('\n');
  const newLines = newString.split('\n');
  const maxLines = Math.max(oldLines.length, newLines.length);
  let addedLines = 0;
  let removedLines = 0;
  for (let i = 0; i < maxLines; i++) {
    if (oldLines[i] !== undefined && newLines[i] !== undefined) {
      if (oldLines[i] !== newLines[i]) {
        removedLines++;
        addedLines++;
      }
    } else if (oldLines[i] !== undefined) removedLines++;
    else if (newLines[i] !== undefined) addedLines++;
  }
  return { addedLines, removedLines };
}

function isPendingPart(part: ToolPart): boolean {
  return part.state !== 'output-available' && part.state !== 'output-error';
}

export type ToolIconName =
  | 'sparkles'
  | 'search'
  | 'folderSearch'
  | 'eye'
  | 'fileCode'
  | 'filePlus'
  | 'terminal'
  | 'globe';

export interface ToolMeta {
  icon: ToolIconName;
  title: (part: ToolPart) => string;
  subtitle?: (part: ToolPart) => string;
}

export const toolRegistry: Record<ToolPartType, ToolMeta> = {
  'tool-Agent': {
    icon: 'sparkles',
    title: (part) => {
      const subagentType = part.input?.subagent_type || 'Agent';
      return isPendingPart(part) ? `Running ${subagentType}` : `${subagentType} completed`;
    },
    subtitle: (part) => {
      const desc = String(part.input?.description || '');
      return desc.length > 50 ? `${desc.slice(0, 47)}...` : desc;
    },
  },
  'tool-Skill': {
    icon: 'sparkles',
    title: () => 'Skill',
    subtitle: (part) => String(part.input?.skill || ''),
  },
  'tool-Grep': {
    icon: 'search',
    title: (part) => {
      if (isPendingPart(part)) return 'Grepping';
      const numFiles = part.output?.numFiles || 0;
      return numFiles > 0 ? `Grepped ${numFiles} files` : 'No matches';
    },
    subtitle: (part) => {
      const pattern = String(part.input?.pattern || '');
      const path = String(part.input?.path || '');
      if (path) {
        const combined = `${pattern} in ${getDisplayPath(path)}`;
        return combined.length > 40 ? `${combined.slice(0, 37)}...` : combined;
      }
      return pattern.length > 40 ? `${pattern.slice(0, 37)}...` : pattern;
    },
  },
  'tool-Read': {
    icon: 'eye',
    title: (part) => (isPendingPart(part) ? 'Reading' : 'Read'),
    subtitle: (part) => {
      const filePath = String(part.input?.file_path || '');
      if (!filePath) return '';
      return filePath.split('/').pop() || '';
    },
  },
  'tool-Edit': {
    icon: 'fileCode',
    title: (part) => {
      const filePath = String(part.input?.file_path || '');
      if (!filePath) return 'Edit';
      return filePath.split('/').pop() || 'Edit';
    },
    subtitle: (part) => {
      if (isPendingPart(part)) return '';
      const oldString = String(part.input?.old_string || '');
      const newString = String(part.input?.new_string || '');
      if (!oldString && !newString) return '';
      if (oldString !== newString) {
        const { addedLines, removedLines } = calculateDiffStats(oldString, newString);
        return `+${addedLines} -${removedLines}`;
      }
      return '';
    },
  },
  'tool-Write': {
    icon: 'filePlus',
    title: () => 'Create',
    subtitle: (part) => {
      const filePath = String(part.input?.file_path || '');
      if (!filePath) return '';
      return filePath.split('/').pop() || '';
    },
  },
  'tool-Bash': {
    icon: 'terminal',
    title: (part) => (isPendingPart(part) ? 'Running command' : 'Ran command'),
    subtitle: (part) => {
      const command = String(part.input?.command || '');
      if (!command) return '';
      let normalized = command.replace(/\\\s*\n\s*/g, ' ').trim();
      normalized = normalized.replace(/\/(?:Users|home|root)\/[^\s"']+/g, (match: string) =>
        getDisplayPath(match),
      );
      return normalized.length > 50 ? `${normalized.slice(0, 47)}...` : normalized;
    },
  },
  'tool-WebSearch': {
    icon: 'search',
    title: (part) => (isPendingPart(part) ? 'Searching web' : 'Searched web'),
    subtitle: (part) => {
      const query = String(part.input?.query || '');
      return query.length > 40 ? `${query.slice(0, 37)}...` : query;
    },
  },
  'tool-Thinking': {
    icon: 'sparkles',
    title: (part) => (isPendingPart(part) ? 'Thinking...' : 'Thought'),
  },
};

/* ── group labels / summaries (tool-group.tsx + ActionsList.tsx) ─────── */

export const GROUP_LABELS: Record<string, [string, string]> = {
  read: ['Reading files', 'Read files'],
  edit: ['Editing files', 'Edited files'],
  command: ['Running commands', 'Ran commands'],
  install: ['Installing dependencies', 'Installed dependencies'],
  validate: ['Validating changes', 'Validated changes'],
  preview: ['Checking preview', 'Checked preview'],
  service: ['Running service action', 'Service action complete'],
};

export function formatElapsedTime(ms: number): string {
  if (ms < 1000) return '';
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (remainingSeconds === 0) return `${minutes}m`;
  return `${minutes}m ${remainingSeconds}s`;
}

function formatCount(value: number, label: string): string {
  return `${value} ${value === 1 ? label : `${label}s`}`;
}

const FILE_PART_TYPES = new Set(['tool-Read', 'tool-Edit', 'tool-Write']);
const SEARCH_PART_TYPES = new Set(['tool-Search', 'tool-Grep', 'tool-Glob', 'tool-WebSearch']);
const COMMAND_PART_TYPES = new Set(['tool-Bash']);

export function summarizeNestedTools(nestedTools: ToolPart[]): string {
  if (nestedTools.length === 0) return '';
  let fileCount = 0;
  let searchCount = 0;
  let commandCount = 0;
  for (const tool of nestedTools) {
    if (FILE_PART_TYPES.has(tool.type)) fileCount += 1;
    else if (SEARCH_PART_TYPES.has(tool.type)) searchCount += 1;
    else if (COMMAND_PART_TYPES.has(tool.type)) commandCount += 1;
  }
  const parts: string[] = [];
  if (fileCount > 0) parts.push(formatCount(fileCount, 'file'));
  if (searchCount > 0) parts.push(`${searchCount} ${searchCount === 1 ? 'search' : 'searches'}`);
  if (commandCount > 0) parts.push(formatCount(commandCount, 'command'));
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

export function formatStreamCounts(nestedTools: ToolPart[]): string {
  let fileCount = 0;
  let searchCount = 0;
  for (const tool of nestedTools) {
    if (FILE_PART_TYPES.has(tool.type)) fileCount += 1;
    else if (SEARCH_PART_TYPES.has(tool.type)) searchCount += 1;
  }
  const parts: string[] = [];
  if (fileCount > 0) parts.push(formatCount(fileCount, 'file'));
  if (searchCount > 0) parts.push(`${searchCount} ${searchCount === 1 ? 'search' : 'searches'}`);
  return parts.join(', ');
}

export function formatWorkedFor(actions: StreamingAction[]): string {
  const starts = actions.map((a) => a.startedAt).filter((n): n is number => typeof n === 'number');
  const ends = actions
    .map((a) => a.completedAt || a.startedAt)
    .filter((n): n is number => typeof n === 'number');
  if (starts.length === 0 || ends.length === 0) return 'worked for a moment';
  const ms = Math.max(0, Math.max(...ends) - Math.min(...starts));
  if (ms < 60_000) {
    const secs = Math.max(1, Math.round(ms / 1000));
    return `worked for ${secs}s`;
  }
  const mins = Math.max(1, Math.round(ms / 60_000));
  return `worked for ${mins} min`;
}

export function phaseCopy(
  actions: StreamingAction[],
  isLive: boolean,
): { title: string; summary: string } {
  if (actions.length === 0) {
    return { title: isLive ? 'Working' : 'Done', summary: 'No visible execution steps.' };
  }
  const activeAction = [...actions]
    .reverse()
    .find((action) => action.status === 'running' || action.status === 'pending');
  const focus = classifyAction(activeAction || actions[actions.length - 1]);
  const complete = actions.every((action) => action.status === 'done' || action.status === 'error');

  if (focus === 'subagent')
    return {
      title: isLive ? 'Running subagent' : 'Subagent complete',
      summary: 'Delegated work is in progress.',
    };
  if (focus === 'plan')
    return { title: isLive ? 'Planning' : 'Plan ready', summary: 'Build plan updated.' };
  if (focus === 'read' || focus === 'search')
    return {
      title: 'Inspecting code',
      summary: 'Syra is reviewing the project before making changes.',
    };
  if (focus === 'edit')
    return {
      title: isLive ? 'Applying changes' : 'Changes applied',
      summary: 'Project files are being updated with the requested work.',
    };
  if (focus === 'command' || focus === 'install' || focus === 'validate')
    return {
      title: isLive ? 'Validating' : 'Validation complete',
      summary: 'Commands and checks confirm the project is ready.',
    };
  if (focus === 'preview')
    return { title: 'Checking preview', summary: 'Syra is confirming the result in the live site.' };
  if (complete)
    return {
      title: 'Done',
      summary: `${actions.length} execution step${actions.length === 1 ? '' : 's'} completed.`,
    };
  return { title: 'Understanding task', summary: 'Syra is preparing the next project steps.' };
}

/** Plan card copy — mirrors planSummaryFromActions() for the agent `plan` event. */
export function planSummaryFromActions(actions: StreamingAction[]): {
  title: string;
  summary: string;
  id?: string;
} {
  const withPlan = [...actions].reverse().find((action) => parseArgs(action.args));
  const args = parseArgs(withPlan?.args);
  const plan = (args.plan && typeof args.plan === 'object' ? args.plan : args) as Record<
    string,
    any
  >;
  const steps = Array.isArray(plan.steps) ? plan.steps : [];
  const title = String(plan.title || plan.name || 'Plan');
  const summaryLines = steps
    .map((step: any, index: number) => {
      if (typeof step === 'string') return `${index + 1}. ${step}`;
      const stepTitle = String(step?.title || step?.name || step?.id || `Step ${index + 1}`);
      const description = step?.description ? ` — ${step.description}` : '';
      return `${index + 1}. ${stepTitle}${description}`;
    })
    .join('\n');
  const fallback = withPlan?.result || String(plan.summary || plan.notes || '');
  return {
    id: typeof plan.id === 'string' ? plan.id : undefined,
    title,
    summary: summaryLines || fallback || 'Plan ready.',
  };
}
