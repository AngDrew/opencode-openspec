import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext, Task, ApplyResult, TaskResult } from "../types";
import {
  isInitialized,
  getChangesDir,
  fileExists,
  readFile,
  hasNoTasks,
} from "../utils/workspace";
import * as path from "path";
import * as fs from "fs/promises";

/**
 * Parse tasks from tasks.md content
 */
function parseTasks(content: string): Task[] {
  const tasks: Task[] = [];
  const lines = content.split("\n");

  for (const line of lines) {
    // Match task pattern: - [ ] 1.1 Task description or - [x] 1.1 Task description
    // Also support simple format: - [ ] Task description
    const match = line.match(/^- \[([ x])\] (\d+(?:\.\d+)*\.?)?\s*(.+)$/);
    if (match) {
      const taskId = match[2] ? match[2].trim() : `task-${tasks.length + 1}`;
      tasks.push({
        id: taskId,
        completed: match[1] === "x",
        description: match[3].trim(),
      });
    }
  }

  return tasks;
}

/**
 * Mark tasks as completed in tasks.md file
 */
async function markTasksCompleted(
  tasksPath: string,
  completedTaskIds: string[]
): Promise<void> {
  try {
    const content = await fs.readFile(tasksPath, "utf8");
    const lines = content.split("\n");

    const updatedLines = lines.map((line) => {
      // Find tasks that match the completed IDs
      const match = line.match(/^- \[([ x])\] (\d+(?:\.\d+)*\.?)?\s*(.+)$/);
      if (match) {
        const taskId = match[2] ? match[2].trim() : "";
        // Check if this task ID or description matches any completed task
        const isCompleted = completedTaskIds.some((id) => id === taskId);
        if (isCompleted) {
          // Mark as completed by replacing [ ] with [x]
          return line.replace(/^- \[ \] /, "- [x] ");
        }
      }
      return line;
    });

    await fs.writeFile(tasksPath, updatedLines.join("\n"), "utf8");
  } catch (error) {
    throw new Error(`Failed to update tasks.md: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

/**
 * Build the prompt for executing a batch of tasks
 */
function buildTaskPrompt(changeId: string, tasks: Task[], context?: string): string {
  const taskList = tasks
    .map((t) => `- ${t.id}: ${t.description}`)
    .join("\n");

  const contextSection = context
    ? `\n## Context\n\n${context}\n`
    : "";

  return `You are working on OpenSpec change "${changeId}".

## Current Tasks to Complete

${taskList}

${contextSection}

## Instructions

1. Implement the tasks listed above following the existing code patterns in the codebase
2. Make minimal, focused changes for each task
3. After completing a task, verify your work by:
   - Checking that the code compiles/builds successfully
   - Running any relevant tests
   - Ensuring the changes match the task description
4. For each task completed, respond with: "Completed: <task-id>"
5. If you encounter an error or need clarification, respond with: "Error: <task-id> - <reason>"

## Rules

- Only implement the specific tasks listed
- Do NOT start other tasks or modify unrelated code
- Use existing patterns and conventions from the codebase
- Check task requirements carefully before implementing
- Run lint/build commands if available to verify your changes

Please implement these tasks and report which ones are completed.`;
}

/**
 * Parse completed tasks from the AI response
 */
function parseCompletedTasks(response: unknown): string[] {
  const completed: string[] = [];

  if (typeof response !== "string") {
    return completed;
  }

  // Match patterns like "Completed: 1.1" or "Completed: task-1"
  const regex = /Completed:\s*(\S+)/gi;
  let match;

  while ((match = regex.exec(response)) !== null) {
    completed.push(match[1]);
  }

  return completed;
}

/**
 * Check for errors in the AI response
 */
function parseErrors(response: unknown): string[] {
  const errors: string[] = [];

  if (typeof response !== "string") {
    return errors;
  }

  // Match patterns like "Error: 1.1 - reason"
  const regex = /Error:\s*(\S+)\s*-\s*(.+)/gi;
  let match;

  while ((match = regex.exec(response)) !== null) {
    errors.push(`${match[1]}: ${match[2]}`);
  }

  return errors;
}

/**
 * Run the Ralph loop to process tasks in batches
 */
async function runRalphLoop(
  changeId: string,
  count: number,
  ctx: PluginContext
): Promise<ApplyResult> {
  const { client, tui, directory } = ctx;

  const changesDir = getChangesDir(directory);
  const tasksPath = path.join(changesDir, changeId, "tasks.md");

  // Read and parse tasks
  const content = await readFile(tasksPath);
  const tasks = parseTasks(content);
  const uncheckedTasks = tasks.filter((t) => !t.completed);

  if (uncheckedTasks.length === 0) {
    return {
      status: "complete",
      message: "All tasks already completed",
      processed: 0,
    };
  }

  const results: TaskResult[] = [];

  // Process in batches
  for (let i = 0; i < uncheckedTasks.length; i += count) {
    const batch = uncheckedTasks.slice(i, i + count);
    const batchStart = i + 1;
    const batchEnd = Math.min(i + count, uncheckedTasks.length);

    // Show progress toast
    await tui.showToast({
      body: {
        message: `Processing tasks ${batchStart}-${batchEnd} of ${uncheckedTasks.length} for "${changeId}"`,
        variant: "info",
      },
    });

    // Build and execute prompt for this batch
    const prompt = buildTaskPrompt(changeId, batch);

    try {
      const response = await client.session.prompt({
        body: {
          parts: [{ type: "text", text: prompt }],
        },
      });

      // Parse the response
      const completed = parseCompletedTasks(response);
      const errors = parseErrors(response);

      // Update tasks.md with completed tasks
      if (completed.length > 0) {
        await markTasksCompleted(tasksPath, completed);
      }

      results.push({
        batchIndex: Math.floor(i / count),
        tasks: batch.map((t) => t.id),
        completed,
        status: errors.length > 0 ? "error" : "success",
        error: errors.length > 0 ? errors.join("; ") : undefined,
      });

      // Show success toast for this batch
      await tui.showToast({
        body: {
          message: `Completed ${completed.length}/${batch.length} tasks in batch ${Math.floor(i / count) + 1}`,
          variant: errors.length > 0 ? "warning" : "success",
        },
      });

      // Stop on error
      if (errors.length > 0) {
        break;
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";

      results.push({
        batchIndex: Math.floor(i / count),
        tasks: batch.map((t) => t.id),
        completed: [],
        status: "error",
        error: errorMessage,
      });

      // Show error toast
      await tui.showToast({
        body: {
          message: `Error in batch ${Math.floor(i / count) + 1}: ${errorMessage}`,
          variant: "error",
        },
      });

      // Stop on error
      break;
    }
  }

  // Determine overall status
  const hasErrors = results.some((r) => r.status === "error");
  const totalCompleted = results.reduce((sum, r) => sum + r.completed.length, 0);

  return {
    status: hasErrors ? "partial" : "complete",
    processed: results.length,
    message: `Processed ${totalCompleted}/${uncheckedTasks.length} tasks across ${results.length} batches`,
    results,
  };
}

/**
 * Apply OpenSpec change tasks using the Ralph loop
 * Processes tasks in batches and automatically marks them complete in tasks.md
 *
 * @param ctx - The plugin context containing directory, client session, and TUI
 * @returns Tool definition for openspec_apply
 *
 * @example
 * ```typescript
 * // Apply with default batch size (1 task)
 * openspec_apply({ changeId: "add-auth" })
 *
 * // Apply with custom batch size
 * openspec_apply({ changeId: "add-auth", count: 5 })
 * ```
 */
export const applyTool = (ctx: PluginContext) => {
  return tool({
    description: "Apply OpenSpec change tasks using the Ralph loop",
    args: {
      changeId: z.string()
        .describe("The change identifier to apply"),
      count: z.number().min(1).max(50).optional().default(1)
        .describe("Number of tasks to process per batch"),
    },
    async execute(args: { changeId: string; count?: number }, _context: unknown) {
      const { directory, tui } = ctx;

      try {
        // Check if workspace is initialized
        const initialized = await isInitialized(directory);
        if (!initialized) {
          return {
            success: false,
            error: "OpenSpec workspace not initialized. Run 'openspec_init' first.",
            status: "error",
          };
        }

        const changesDir = getChangesDir(directory);
        const changePath = path.join(changesDir, args.changeId);

        // Check if change exists
        if (!(await fileExists(changePath))) {
          return {
            success: false,
            error: `Change "${args.changeId}" not found`,
            status: "error",
          };
        }

        // Check if change has tasks
        const noTasks = await hasNoTasks(changePath);
        if (noTasks) {
          return {
            success: false,
            error: `Change "${args.changeId}" has no tasks. Use 'openspec_ff' to fast-forward first.`,
            status: "error",
          };
        }

        const tasksPath = path.join(changePath, "tasks.md");

        // Verify tasks file exists
        if (!(await fileExists(tasksPath))) {
          return {
            success: false,
            error: `Tasks file not found for change "${args.changeId}"`,
            status: "error",
          };
        }

        // Show initial toast
        await tui.showToast({
          body: {
            message: `Starting Ralph loop for "${args.changeId}" with batch size ${args.count || 1}...`,
            variant: "info",
          },
        });

        // Run the Ralph loop
        const result = await runRalphLoop(args.changeId, args.count || 1, ctx);

        // Show final toast
        const finalVariant = result.status === "complete" ? "success" : result.status === "partial" ? "warning" : "error";
        await tui.showToast({
          body: {
            message: result.message || `Ralph loop ${result.status}`,
            variant: finalVariant,
          },
        });

        return {
          success: result.status !== "error",
          status: result.status,
          changeId: args.changeId,
          processed: result.processed,
          message: result.message,
          results: result.results,
        };
      } catch (error) {
        // Show error toast
        await tui.showToast({
          body: {
            message: `Ralph loop failed: ${error instanceof Error ? error.message : "Unknown error"}`,
            variant: "error",
          },
        });

        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error during apply",
          status: "error",
        };
      }
    },
  });
};
