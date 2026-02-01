// Import type from the official plugin SDK
import type { PluginContext } from "@opencode-ai/plugin";

// Import all 7 tool implementations
import { listTool } from "./tools/list";
import { viewTool } from "./tools/view";
import { initTool } from "./tools/init";
import { newTool } from "./tools/newChange";
import { ffTool } from "./tools/fastForward";
import { applyTool } from "./tools/apply";
import { archiveTool } from "./tools/archive";

// Re-export types for external use
export type { PluginContext } from "@opencode-ai/plugin";
export type { ChangeInfo, SpecInfo, Task, ApplyResult, TaskResult } from "./types";

/**
 * OpenSpec plugin for OpenCode
 * 
 * Provides 7 custom tools for OpenSpec workflow management:
 * - openspec_list: List all changes and specs
 * - openspec_view: View change details and artifacts
 * - openspec_init: Initialize a new OpenSpec workspace
 * - openspec_new: Create a new OpenSpec change
 * - openspec_ff: Fast-forward scaffold-only changes
 * - openspec_apply: Apply changes via the Ralph loop
 * - openspec_archive: Archive completed changes
 * 
 * @example
 * ```typescript
 * import { OpenSpecPlugin } from "opencode-openspec";
 * 
 * // Plugin is automatically loaded by OpenCode
 * export default OpenSpecPlugin;
 * ```
 */
export async function OpenSpecPlugin(ctx: PluginContext) {
  // Register all 7 custom tools
  return {
    tool: {
      openspec_list: listTool(ctx),
      openspec_view: viewTool(ctx),
      openspec_init: initTool(ctx),
      openspec_new: newTool(ctx),
      openspec_ff: ffTool(ctx),
      openspec_apply: applyTool(ctx),
      openspec_archive: archiveTool(ctx),
    },
  };
}

// Default export for OpenCode plugin loading
export default OpenSpecPlugin;
