import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext } from "../types";
import {
  isInitialized,
  getChangesDir,
  getArchiveDir,
  fileExists,
} from "../utils/workspace";
import * as path from "path";
import * as fs from "fs/promises";

/**
 * Parse tasks from tasks.md content and count completion status
 */
function parseTaskStats(content: string): { completed: number; total: number; incompleteTasks: string[] } {
  const lines = content.split("\n");
  let completed = 0;
  let total = 0;
  const incompleteTasks: string[] = [];

  for (const line of lines) {
    const match = line.match(/^- \[([ x])\] (\d+(?:\.\d+)*\.?)?\s*(.+)$/);
    if (match) {
      total++;
      const taskId = match[2] ? match[2].trim() : `task-${total}`;
      if (match[1] === "x") {
        completed++;
      } else {
        incompleteTasks.push(taskId);
      }
    }
  }

  return { completed, total, incompleteTasks };
}

/**
 * Get current date in YYYY-MM-DD format
 */
function getFormattedDate(): string {
  const now = new Date();
  return now.toISOString().split("T")[0];
}

/**
 * Archive a completed OpenSpec change
 * Moves change from openspec/changes/ to openspec/changes/archive/
 *
 * @param ctx - The plugin context containing directory and TUI
 * @returns Tool definition for openspec_archive
 *
 * @example
 * ```typescript
 * // Archive a completed change
 * openspec_archive({ changeId: "add-auth" })
 *
 * // Force archive with incomplete tasks
 * openspec_archive({ changeId: "add-auth", force: true })
 * ```
 */
export const archiveTool = (ctx: PluginContext) => {
  return tool({
    description: "Archive a completed OpenSpec change",
    args: {
      changeId: z.string()
        .describe("The change identifier to archive"),
      force: z.boolean().optional().default(false)
        .describe("Archive even if tasks are incomplete"),
    },
    async execute(args: { changeId: string; force?: boolean }, _context: unknown) {
      const { directory, tui } = ctx;

      try {
        // Check if workspace is initialized
        const initialized = await isInitialized(directory);
        if (!initialized) {
          return {
            success: false,
            error: "OpenSpec workspace not initialized. Run 'openspec_init' first.",
            archived: false,
          };
        }

        const changesDir = getChangesDir(directory);
        const changePath = path.join(changesDir, args.changeId);

        // Check if change exists in active changes
        if (!(await fileExists(changePath))) {
          // Check if already archived
          const archiveDir = getArchiveDir(directory);
          const archivedPath = path.join(archiveDir, args.changeId);

          if (await fileExists(archivedPath)) {
            return {
              success: false,
              error: `Change "${args.changeId}" is already archived`,
              archived: false,
              alreadyArchived: true,
            };
          }

          return {
            success: false,
            error: `Change "${args.changeId}" not found`,
            archived: false,
          };
        }

        // Check task completion status
        const tasksPath = path.join(changePath, "tasks.md");
        let taskStats = { completed: 0, total: 0, incompleteTasks: [] as string[] };
        let hasIncompleteTasks = false;

        if (await fileExists(tasksPath)) {
          const content = await fs.readFile(tasksPath, "utf8");
          taskStats = parseTaskStats(content);
          hasIncompleteTasks = taskStats.incompleteTasks.length > 0;

          if (hasIncompleteTasks && !args.force) {
            return {
              success: false,
              error: `Change "${args.changeId}" has ${taskStats.incompleteTasks.length} incomplete tasks. Use force=true to archive anyway.`,
              archived: false,
              incompleteTasks: taskStats.incompleteTasks,
              taskStats: {
                completed: taskStats.completed,
                total: taskStats.total,
              },
            };
          }
        }

        // Show toast
        await tui.showToast({
          body: {
            message: `Archiving change "${args.changeId}"...`,
            variant: "info",
          },
        });

        // Ensure archive directory exists
        const archiveDir = getArchiveDir(directory);
        try {
          await fs.mkdir(archiveDir, { recursive: true });
        } catch (error) {
          throw new Error(`Failed to create archive directory: ${error instanceof Error ? error.message : "Unknown error"}`);
        }

        // Generate archive name with date
        const date = getFormattedDate();
        const archiveName = `${date}-${args.changeId}`;
        const archivePath = path.join(archiveDir, archiveName);

        // Check if archive target already exists
        if (await fileExists(archivePath)) {
          return {
            success: false,
            error: `Archive "${archiveName}" already exists. Remove it or use a different date.`,
            archived: false,
            archivePath,
          };
        }

        // Move change to archive
        try {
          await fs.rename(changePath, archivePath);
        } catch (error) {
          throw new Error(`Failed to move change to archive: ${error instanceof Error ? error.message : "Unknown error"}`);
        }

        // Show success toast
        const toastMessage = hasIncompleteTasks
          ? `Change "${args.changeId}" archived with ${taskStats.incompleteTasks.length} incomplete tasks`
          : `Change "${args.changeId}" archived successfully`;

        await tui.showToast({
          body: {
            message: toastMessage,
            variant: hasIncompleteTasks ? "warning" : "success",
          },
        });

        return {
          success: true,
          archived: true,
          changeId: args.changeId,
          archiveName,
          archivePath,
          taskStats: {
            completed: taskStats.completed,
            total: taskStats.total,
          },
          hasIncompleteTasks,
          message: `Change "${args.changeId}" archived to "${archiveName}"`,
        };
      } catch (error) {
        // Show error toast
        await tui.showToast({
          body: {
            message: `Failed to archive change: ${error instanceof Error ? error.message : "Unknown error"}`,
            variant: "error",
          },
        });

        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error during archive",
          archived: false,
        };
      }
    },
  });
};
