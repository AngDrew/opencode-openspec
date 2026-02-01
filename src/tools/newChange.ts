import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext } from "../types";
import {
  isInitialized,
  getChangesDir,
  fileExists,
} from "../utils/workspace";
import * as path from "path";

/**
 * Validate change ID (kebab-case)
 */
function validateChangeId(changeId: string): boolean {
  // Must be lowercase letters, numbers, and hyphens only
  // Must start with a letter
  // Must not end with a hyphen
  // Must not have consecutive hyphens
  const kebabCaseRegex = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
  return kebabCaseRegex.test(changeId);
}

/**
 * Generate .openspec.yaml content
 */
function generateOpenSpecYaml(changeId: string, type: string): string {
  return `schema: spec-driven
name: ${changeId}
type: ${type}
created: ${new Date().toISOString()}
`;
}

/**
 * Create a new OpenSpec change with scaffolding
 * Validates change ID format and creates .openspec.yaml and specs/ directory
 *
 * @param ctx - The plugin context containing directory, Bun shell ($), and TUI
 * @returns Tool definition for openspec_new
 *
 * @example
 * ```typescript
 * // Create a new feature change
 * openspec_new({ changeId: "add-auth", type: "feature" })
 *
 * // Create a fix change (type defaults to "feature")
 * openspec_new({ changeId: "fix-timeout" })
 * ```
 */
export const newTool = (ctx: PluginContext) => {
  return tool({
    description: "Create a new OpenSpec change",
    args: {
      changeId: z.string()
        .describe("The change identifier (kebab-case)"),
      type: z.enum(["feature", "fix", "refactor", "docs", "test"]).optional()
        .describe("Type of change"),
    },
    async execute(args: { changeId: string; type?: string }, _context: unknown) {
      const { directory, $, tui } = ctx;

      try {
        // Check if workspace is initialized
        const initialized = await isInitialized(directory);
        if (!initialized) {
          return {
            success: false,
            error: "OpenSpec workspace not initialized. Run 'openspec_init' first.",
            created: false,
          };
        }

        // Validate change ID
        if (!validateChangeId(args.changeId)) {
          return {
            success: false,
            error: `Invalid change ID "${args.changeId}". Use kebab-case (e.g., "my-change", "add-auth"). Only lowercase letters, numbers, and single hyphens allowed.`,
            created: false,
          };
        }

        const changesDir = getChangesDir(directory);
        const changePath = path.join(changesDir, args.changeId);

        // Check if change already exists
        if (await fileExists(changePath)) {
          return {
            success: false,
            error: `Change "${args.changeId}" already exists`,
            created: false,
          };
        }

        // Show toast
        await tui.showToast({
          body: {
            message: `Creating change "${args.changeId}"...`,
            variant: "info",
          },
        });

        // Create change directory
        const result = await $`mkdir -p ${changePath}`;
        if (result.exitCode !== 0) {
          throw new Error(`Failed to create change directory: ${result.stderr}`);
        }

        // Create .openspec.yaml
        const changeType = args.type || "feature";
        const openSpecContent = generateOpenSpecYaml(args.changeId, changeType);
        const openSpecPath = path.join(changePath, ".openspec.yaml");

        const writeResult = await $`echo ${openSpecContent} > ${openSpecPath}`;
        if (writeResult.exitCode !== 0) {
          throw new Error(`Failed to create .openspec.yaml: ${writeResult.stderr}`);
        }

        // Create specs directory
        const specsDir = path.join(changePath, "specs");
        const mkdirSpecsResult = await $`mkdir -p ${specsDir}`;
        if (mkdirSpecsResult.exitCode !== 0) {
          throw new Error(`Failed to create specs directory: ${mkdirSpecsResult.stderr}`);
        }

        // Show success toast
        await tui.showToast({
          body: {
            message: `Change "${args.changeId}" created successfully`,
            variant: "success",
          },
        });

        return {
          success: true,
          created: true,
          changeId: args.changeId,
          path: changePath,
          type: changeType,
          message: `Change "${args.changeId}" created. Use 'openspec_ff' to fast-forward and create all artifacts.`,
        };
      } catch (error) {
        // Show error toast
        await tui.showToast({
          body: {
            message: `Failed to create change: ${error instanceof Error ? error.message : "Unknown error"}`,
            variant: "error",
          },
        });

        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error creating change",
          created: false,
        };
      }
    },
  });
};
