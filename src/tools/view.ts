import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext, ChangeInfo, Task } from "../types";
import {
  getChangesDir,
  getArchiveDir,
  fileExists,
  readFile,
  isScaffoldOnlyActiveChange,
  hasNoTasks,
} from "../utils/workspace";
import * as path from "path";

/**
 * Parse tasks from tasks.md content
 */
function parseTasks(content: string): Task[] {
  const tasks: Task[] = [];
  const lines = content.split("\n");

  for (const line of lines) {
    // Match task pattern: - [ ] 1.1 Task description or - [x] 1.1 Task description
    const match = line.match(/^- \[([ x])\] (\d+\.\d+(?:\.\d+)?)\s*(.+)$/);
    if (match) {
      tasks.push({
        id: match[2],
        completed: match[1] === "x",
        description: match[3].trim(),
      });
    }
  }

  return tasks;
}

/**
 * Parse proposal.md to extract summary
 */
function parseProposalSummary(content: string): string {
  // Try to find the main proposal description
  const lines = content.split("\n");
  let inFrontmatter = false;
  let foundHeading = false;

  for (const line of lines) {
    // Skip frontmatter
    if (line.trim() === "---") {
      inFrontmatter = !inFrontmatter;
      continue;
    }
    if (inFrontmatter) continue;

    // Skip the title heading
    if (line.startsWith("# ") && !foundHeading) {
      foundHeading = true;
      continue;
    }

    // First non-empty line after title is the summary
    if (line.trim() && !line.startsWith("#")) {
      return line.trim().substring(0, 200);
    }
  }

  return "";
}

/**
 * List artifacts in a change directory
 */
async function listArtifacts(changePath: string): Promise<string[]> {
  const artifacts: string[] = [];
  const fs = await import("fs/promises");

  try {
    const entries = await fs.readdir(changePath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        artifacts.push(entry.name);
      } else if (entry.isDirectory() && entry.name === "specs") {
        const specDir = path.join(changePath, "specs");
        const specFiles = await fs.readdir(specDir);
        for (const spec of specFiles) {
          if (spec.endsWith(".md")) {
            artifacts.push(`specs/${spec}`);
          }
        }
      }
    }
  } catch {
    // Ignore errors
  }

  return artifacts;
}

/**
 * View OpenSpec change details and artifacts
 * Retrieves change metadata, task completion status, and available artifacts
 *
 * @param ctx - The plugin context containing directory path
 * @returns Tool definition for openspec_view
 *
 * @example
 * ```typescript
 * // View change details
 * openspec_view({ changeId: "add-auth" })
 * ```
 */
export const viewTool = (ctx: PluginContext) => {
  return tool({
    description: "View OpenSpec change details and artifacts",
    args: {
      changeId: z.string()
        .describe("The change identifier to view"),
    },
    async execute(args: { changeId: string }, _context: unknown) {
      const { directory } = ctx;

      try {
        // Look in active changes first
        let changePath = path.join(getChangesDir(directory), args.changeId);
        let isActive = true;

        // If not found, check archive
        if (!(await fileExists(changePath))) {
          changePath = path.join(getArchiveDir(directory), args.changeId);
          isActive = false;

          if (!(await fileExists(changePath))) {
            return {
              success: false,
              error: `Change "${args.changeId}" not found`,
              change: null,
              tasks: [],
            };
          }
        }

        // Gather change info
        const isScaffoldOnly = isActive ? await isScaffoldOnlyActiveChange(changePath) : false;
        const hasTasks = !(await hasNoTasks(changePath));
        const tasksStats = hasTasks
          ? parseTasks(await readFile(path.join(changePath, "tasks.md")))
          : [];

        const changeInfo: ChangeInfo = {
          id: args.changeId,
          path: changePath,
          isActive,
          isScaffoldOnly,
          hasTasks,
          completedTasks: tasksStats.filter((t) => t.completed).length,
          totalTasks: tasksStats.length,
        };

        // Read proposal summary if available
        let summary = "";
        const proposalPath = path.join(changePath, "proposal.md");
        if (await fileExists(proposalPath)) {
          const proposalContent = await readFile(proposalPath);
          summary = parseProposalSummary(proposalContent);
        }

        // List artifacts
        const artifacts = await listArtifacts(changePath);

        return {
          success: true,
          change: {
            ...changeInfo,
            summary,
            artifacts,
          },
          tasks: tasksStats,
        };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error viewing change",
          change: null,
          tasks: [],
        };
      }
    },
  });
};
