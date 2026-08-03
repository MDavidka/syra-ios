/**
 * Ported from `glovix/components/Chat.tsx` (shortFilePath + getActionDisplayName).
 * These strings are what the tool rows show, so they must match exactly.
 */

const NEXT_ROUTE_FILES = new Set([
  'page.tsx',
  'page.ts',
  'layout.tsx',
  'layout.ts',
  'route.ts',
  'route.tsx',
  'loading.tsx',
  'error.tsx',
  'not-found.tsx',
  'template.tsx',
  'default.tsx',
  'globals.css',
  'index.tsx',
  'index.ts',
]);

/** Claude-Code-style short path: filename only, plus the parent for route files. */
export function shortFilePath(path: string): string {
  if (!path) return '';
  const parts = path.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
  const base = parts[parts.length - 1] || path;
  if (NEXT_ROUTE_FILES.has(base) && parts.length > 1) {
    return `${parts[parts.length - 2]}/${base}`;
  }
  return base;
}

function decodeHtml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function getActionDisplayName(toolName: string, args: string): string {
  if (!toolName) return 'Preparing...';

  const extract = (key: string) => {
    const match = args.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)`));
    return match ? decodeHtml(match[1]) : '';
  };

  try {
    const parsed = JSON.parse(args);
    switch (toolName) {
      case 'createFile':
      case 'write_file':
      case 'editFile':
      case 'edit_file':
        return shortFilePath(parsed.path || '');
      case 'apply_patch':
        return shortFilePath(parsed.path || parsed.file || '');
      case 'readFile':
      case 'read_file':
        return shortFilePath(parsed.path || '');
      case 'readMultipleFiles':
      case 'read_multiple_files':
        return `${(parsed.paths || []).length} files`;
      case 'file_created':
      case 'file_modified':
      case 'file_deleted':
        return shortFilePath(parsed.path || parsed.file || parsed.file_path || '');
      case 'deleteFile':
        return shortFilePath(parsed.path || '');
      case 'renameFile':
        return parsed.oldPath
          ? `${shortFilePath(parsed.oldPath)} → ${shortFilePath(parsed.newPath)}`
          : '';
      case 'grep':
      case 'searchInFiles':
        return decodeHtml(parsed.pattern || parsed.query || '');
      case 'createWorkspace':
        return 'Syte API';
      case 'setDomain':
        return decodeHtml(parsed.domain || '');
      case 'startPreview':
        return 'sycord.site preview';
      case 'typeCheck':
        return 'Workspace';
      case 'executeCommand':
      case 'execute_command':
        return decodeHtml(parsed.command || 'shell');
      case 'command_run':
        return decodeHtml(parsed.command || parsed.cmd || 'shell');
      case 'lintCheck':
        return parsed.path || 'src/';
      case 'listFiles':
      case 'getErrors':
        return 'Workspace';
      case 'batchCreateFiles':
        return `${(parsed.files || []).length} files`;
      case 'planning':
        if (parsed.action === 'updateStep' && parsed.stepId)
          return String(parsed.stepId).replace(/-/g, ' ');
        if (parsed.action === 'create') return parsed.title || parsed.appType || 'new plan';
        return parsed.action || 'pipeline';
      case 'update_plan':
        return Array.isArray(parsed.steps)
          ? `${parsed.steps.length} steps`
          : parsed.title || 'plan';
      case 'screenshot_preview':
      case 'screenshot':
        return parsed.route || parsed.viewport || 'preview';
      case 'service':
        return parsed.action || parsed.name || 'service';
      case 'deploy':
        return 'sycord.site';
      default:
        return '';
    }
  } catch {
    switch (toolName) {
      case 'createFile':
      case 'write_file':
      case 'editFile':
      case 'edit_file':
      case 'apply_patch':
      case 'readFile':
      case 'read_file':
      case 'file_created':
      case 'file_modified':
      case 'file_deleted':
      case 'deleteFile':
        return shortFilePath(extract('path') || extract('file') || extract('file_path'));
      case 'lintCheck':
        return extract('path');
      case 'readMultipleFiles':
        return 'Multiple files';
      case 'renameFile': {
        const oldP = extract('oldPath');
        const newP = extract('newPath');
        return oldP ? `${oldP} → ${newP}` : oldP;
      }
      case 'grep':
      case 'searchInFiles':
        return extract('pattern') || extract('query');
      case 'batchCreateFiles':
        return 'Multiple files';
      case 'planning':
        return extract('title') || extract('stepId') || extract('action') || 'pipeline';
      case 'update_plan':
        return 'plan';
      case 'screenshot_preview':
      case 'screenshot':
        return extract('route') || 'preview';
      case 'getErrors':
        return 'Workspace';
      case 'setDomain':
        return extract('domain') || 'domain';
      case 'startPreview':
        return 'preview';
      case 'deploy':
        return 'sycord.site';
      default:
        return '';
    }
  }
}
