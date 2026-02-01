import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext, ChangeInfo, SpecInfo } from "../types";
import {
  isInitialized,
  getChangesDir,
  getSpecsDir,
  getArchiveDir,
  listDirectories,
  listFiles,
  isScaffoldOnlyActiveChange,
  hasNoTasks,
} from "../utils/workspace";
import * as path from "path";

/**
 * Parse tasks from a tasks.md file content
 */
function parseTasks(content: string): { completed: number; total: number } {
  const lines = content.split("\n");
  let completed = 0;
  let total = 0;

  for (const line of lines) {
    const match = line.match(/^- \[([ x])\] /);
    if (match) {
      total++;
      if (match[1] === "x") {
        completed++;
      }
    }
  }

  return { completed, total };
}

/**
 * Read and parse tasks.md file
 */
async function readTasksStats(tasksPath: string): Promise<{ completed: number; total: number }> {
  try {
    const fs = await import("fs/promises");
    const content = await fs.readFile(tasksPath, "utf8");
    return parseTasks(content);
  } catch {
    return { completed: 0, total: 0 };
  }
}

/**
 * Get spec title from frontmatter or filename
 */
function parseSpecTitle(content: string, filename: string): string {
  // Try to extract title from frontmatter
  const frontmatterMatch = content.match(/^---\n[\s\S]*?title:\s*["']?([^"'\n]+)["']?\n[\s\S]*?---/);
  if (frontmatterMatch) {
    return frontmatterMatch[1].trim();
  }
  // Fallback to filename
  return filename.replace(/\.md$/, "").replace(/-/g, " ");
}

/**
 * Get spec description from content
 */
function parseSpecDescription(content: string): string {
  // Try to extract description from frontmatter
  const frontmatterMatch = content.match(/^---\n[\s\S]*?description:\s*["']?([^"'\n]+)["']?\n[\s\S]*?---/);
  if (frontmatterMatch) {
    return frontmatterMatch[1].trim();
  }
  // Try first paragraph after frontmatter or first heading
  const contentWithoutFrontmatter = content.replace(/^---\n[\s\S]*?---\n*/, "");
  const firstParagraph = contentWithoutFrontmatter.match(/\n\n([^#\n][^\n]*)/);
  if (firstParagraph) {
    return firstParagraph[1].trim().substring(0, 100);
  }
  return "";
}

/**
 * List all OpenSpec changes and specifications
 * Scans the openspec/ directory for active/archived changes and available specs
 *
 * @param ctx - The plugin context containing directory path
 * @returns Tool definition for openspec_list
 *
 * @example
 * ```typescript
 * // List all active changes
 * openspec_list({})
 *
 * // List including archived changes
 * openspec_list({ showArchived: true })
 *
 * // Filter by name pattern
 * openspec_list({ filter: "auth" })
 * ```
 */
export const listTool = (ctx: PluginContext) => {
  return tool({
    description: "List all OpenSpec changes and specifications",
    args: {
      showArchived: z.boolean().optional()
        .describe("Include archived changes in the list"),
      filter: z.string().optional()
        .describe("Filter changes/specs by name pattern"),
    },
    async execute(args, _context) {
      const { directory } = ctx;

      // Check if workspace is initialized
      const initialized = await isInitialized(directory);
      if (!initialized) {
        return {
          success: false,
          error: "OpenSpec workspace not initialized. Run 'openspec init' first.",
          changes: [],
          specs: [],
          totalActive: 0,
          totalArchived: 0,
          totalSpecs: 0,
        };
      }

      try {
        const changes: ChangeInfo[] = [];
        const specs: SpecInfo[] = [];

        // Scan active changes
        const changesDir = getChangesDir(directory);
        const activeChangeIds = await listDirectories(changesDir);

        for (const changeId of activeChangeIds) {
          // Skip archive directory and hidden directories
          if (changeId === "archive" || changeId.startsWith(".")) {
            continue;
          }

          // Apply filter if provided
          if (args.filter && !changeId.includes(args.filter)) {
            continue;
          }

          const changePath = path.join(changesDir, changeId);
          const isScaffoldOnly = await isScaffoldOnlyActiveChange(changePath);
          const hasTasks = !(await hasNoTasks(changePath));
          const tasksStats = hasTasks
            ? await readTasksStats(path.join(changePath, "tasks.md"))
            : { completed: 0, total: 0 };

          changes.push({
            id: changeId,
            path: changePath,
            isActive: true,
            isScaffoldOnly,
            hasTasks,
            completedTasks: tasksStats.completed,
            totalTasks: tasksStats.total,
          });
        }

        // Scan archived changes if requested
        if (args.showArchived) {
          const archiveDir = getArchiveDir(directory);
          const archivedChangeIds = await listDirectories(archiveDir);

          for (const changeId of archivedChangeIds) {
            // Apply filter if provided
            if (args.filter && !changeId.includes(args.filter)) {
              continue;
            }

            const changePath = path.join(archiveDir, changeId);
            const hasTasks = !(await hasNoTasks(changePath));
            const tasksStats = hasTasks
              ? await readTasksStats(path.join(changePath, "tasks.md"))
              : { completed: 0, total: 0 };

            changes.push({
              id: changeId,
              path: changePath,
              isActive: false,
              isScaffoldOnly: false,
              hasTasks,
              completedTasks: tasksStats.completed,
              totalTasks: tasksStats.total,
            });
          }
        }

        // Scan specs
        const specsDir = getSpecsDir(directory);
        const specFiles = await listFiles(specsDir, ".md");

        for (const specFile of specFiles) {
          const specId = specFile.replace(/\.md$/, "");

          // Apply filter if provided
          if (args.filter && !specId.includes(args.filter)) {
            continue;
          }

          const specPath = path.join(specsDir, specFile);
          const fs = await import("fs/promises");
          const content = await fs.readFile(specPath, "utf8");

          specs.push({
            id: specId,
            path: specPath,
            title: parseSpecTitle(content, specFile),
            description: parseSpecDescription(content),
          });
        }

        return {
          success: true,
          changes,
          specs,
          totalActive: changes.filter((c) => c.isActive).length,
          totalArchived: changes.filter((c) => !c.isActive).length,
          totalSpecs: specs.length,
        };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error scanning workspace",
          changes: [],
          specs: [],
          totalActive: 0,
          totalArchived: 0,
          totalSpecs: 0,
        };
      }
    },
  });
};
