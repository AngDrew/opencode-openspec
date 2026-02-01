import * as path from 'path';
import * as fs from 'fs/promises';

/**
 * Check if the directory is an OpenSpec workspace (has openspec/ directory)
 */
export async function isInitialized(dir: string): Promise<boolean> {
  const openspecPath = path.join(dir, 'openspec');
  try {
    const stats = await fs.stat(openspecPath);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Get the OpenSpec root directory path
 */
export function getOpenSpecRoot(dir: string): string {
  return path.join(dir, 'openspec');
}

/**
 * Get the changes directory path
 */
export function getChangesDir(dir: string): string {
  return path.join(getOpenSpecRoot(dir), 'changes');
}

/**
 * Get the specs directory path
 */
export function getSpecsDir(dir: string): string {
  return path.join(getOpenSpecRoot(dir), 'specs');
}

/**
 * Get the archive directory path
 */
export function getArchiveDir(dir: string): string {
  return path.join(getChangesDir(dir), 'archive');
}

/**
 * Check if a file exists
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Read a file and return its contents
 */
export async function readFile(filePath: string): Promise<string> {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return content;
  } catch (error) {
    throw new Error(`Failed to read file: ${filePath} - ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * List all directories in a given path
 */
export async function listDirectories(dirPath: string): Promise<string[]> {
  try {
    const items = await fs.readdir(dirPath, { withFileTypes: true });
    return items
      .filter(item => item.isDirectory())
      .map(item => item.name);
  } catch {
    return [];
  }
}

/**
 * List all files in a given path, optionally filtered by extension
 */
export async function listFiles(dirPath: string, extension: string = '.md'): Promise<string[]> {
  try {
    const items = await fs.readdir(dirPath, { withFileTypes: true });
    return items
      .filter(item => item.isFile() && item.name.endsWith(extension))
      .map(item => item.name);
  } catch {
    return [];
  }
}

/**
 * Check if a change is scaffold-only (only contains .openspec.yaml)
 * A scaffold-only change contains ONLY `.openspec.yaml` at the change root.
 * No proposal/design/tasks/specs files exist yet.
 */
export async function isScaffoldOnlyActiveChange(changeDir: string): Promise<boolean> {
  try {
    const items = await fs.readdir(changeDir, { withFileTypes: true });
    let hasOpenSpecYaml = false;
    let hasOtherEntries = false;

    for (const item of items) {
      // Ignore common system files
      if (item.name === '.DS_Store' && item.isFile()) {
        continue;
      }
      if (item.name === 'Thumbs.db' && item.isFile()) {
        continue;
      }

      // Check for .openspec.yaml
      if (item.name === '.openspec.yaml' && item.isFile()) {
        hasOpenSpecYaml = true;
        continue;
      }

      // Allow an empty `specs/` directory (optionally containing only `.gitkeep`)
      if (item.name === 'specs' && item.isDirectory()) {
        try {
          const specEntries = await fs.readdir(path.join(changeDir, 'specs'), { withFileTypes: true });
          const nonIgnorable = specEntries.filter(entry => {
            if (!entry.isFile()) return true;
            return entry.name !== '.gitkeep' && entry.name !== '.DS_Store' && entry.name !== 'Thumbs.db';
          });
          if (nonIgnorable.length === 0) {
            continue;
          }
        } catch {
          // If we can't read it, treat it as non-empty to be safe
        }
      }

      hasOtherEntries = true;
      break;
    }

    return hasOpenSpecYaml && !hasOtherEntries;
  } catch {
    return false;
  }
}

/**
 * Check if a change has no tasks (tasks.md does not exist)
 * Fast-forward is available when there are no tasks yet.
 */
export async function hasNoTasks(changeDir: string): Promise<boolean> {
  try {
    const tasksPath = path.join(changeDir, 'tasks.md');
    const hasTasks = await fileExists(tasksPath);
    return !hasTasks;
  } catch {
    return true; // Assume no tasks if we can't check
  }
}

/**
 * Count requirements in a spec file
 * Requirements are identified by lines starting with "### Requirement:"
 */
export async function countRequirementsInSpec(specPath: string): Promise<number> {
  try {
    const content = await readFile(specPath);
    const requirementMatches = content.match(/^### Requirement:/gm);
    return requirementMatches ? requirementMatches.length : 0;
  } catch {
    return 0;
  }
}
