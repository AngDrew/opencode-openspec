import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext } from "../types";
import { isInitialized, getOpenSpecRoot, getChangesDir, getSpecsDir } from "../utils/workspace";
import * as path from "path";

/**
 * Initialize a new OpenSpec workspace
 * Creates the openspec/ directory structure with changes/ and specs/ subdirectories
 *
 * @param ctx - The plugin context containing directory, Bun shell ($), and TUI
 * @returns Tool definition for openspec_init
 *
 * @example
 * ```typescript
 * // Initialize new workspace
 * openspec_init({})
 *
 * // Force reinitialize existing workspace
 * openspec_init({ force: true })
 * ```
 */
export const initTool = (ctx: PluginContext) => {
  return tool({
    description: "Initialize a new OpenSpec workspace",
    args: {
      force: z.boolean().optional()
        .describe("Overwrite existing OpenSpec workspace"),
    },
    async execute(args: { force?: boolean }, _context: unknown) {
      const { directory, $, tui } = ctx;

      try {
        // Check if already initialized
        const alreadyInitialized = await isInitialized(directory);

        if (alreadyInitialized && !args.force) {
          return {
            success: false,
            error: "OpenSpec workspace already exists. Use force=true to overwrite.",
            initialized: false,
          };
        }

        // Show toast for long operation
        await tui.showToast({
          body: {
            message: alreadyInitialized ? "Reinitializing OpenSpec workspace..." : "Initializing OpenSpec workspace...",
            variant: "info",
          },
        });

        // Use Bun shell to run openspec init command
        const openspecRoot = getOpenSpecRoot(directory);
        const changesDir = getChangesDir(directory);
        const specsDir = getSpecsDir(directory);

        // Create directory structure using Bun shell
        const result = await $`mkdir -p ${changesDir}/archive ${specsDir}`;

        if (result.exitCode !== 0) {
          throw new Error(`Failed to create directories: ${result.stderr}`);
        }

        // Create a basic .gitkeep in specs directory
        const gitkeepResult = await $`touch ${specsDir}/.gitkeep`;

        if (gitkeepResult.exitCode !== 0) {
          // Non-critical error, just log it
          console.warn("Failed to create .gitkeep file");
        }

        // Show success toast
        await tui.showToast({
          body: {
            message: alreadyInitialized
              ? "OpenSpec workspace reinitialized successfully"
              : "OpenSpec workspace initialized successfully",
            variant: "success",
          },
        });

        return {
          success: true,
          initialized: true,
          path: openspecRoot,
          message: alreadyInitialized
            ? "OpenSpec workspace reinitialized"
            : "OpenSpec workspace initialized",
        };
      } catch (error) {
        // Show error toast
        await tui.showToast({
          body: {
            message: `Failed to initialize OpenSpec: ${error instanceof Error ? error.message : "Unknown error"}`,
            variant: "error",
          },
        });

        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error during initialization",
          initialized: false,
        };
      }
    },
  });
};
