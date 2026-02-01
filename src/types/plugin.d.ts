/**
 * Type declarations for @opencode-ai/plugin
 * This is a stub for the OpenCode plugin SDK that will be published to npm
 */

declare module "@opencode-ai/plugin" {
  import { z } from "zod";

  /**
   * Tool argument schema definition
   */
  export interface ToolArgs {
    [key: string]: z.ZodType;
  }

  /**
   * Tool definition returned by the tool() function
   */
  export interface ToolDefinition<TArgs extends ToolArgs = ToolArgs> {
    description: string;
    args: TArgs;
    execute: (
      args: { [K in keyof TArgs]: z.infer<TArgs[K]> },
      context: ToolContext
    ) => Promise<unknown>;
  }

  /**
   * Context provided to tool execute functions
   */
  export interface ToolContext {
    directory: string;
  }

  /**
   * Create a tool definition
   */
  export function tool<TArgs extends ToolArgs>(config: {
    description: string;
    args: TArgs;
    execute: (
      args: { [K in keyof TArgs]: z.infer<TArgs[K]> },
      context: ToolContext
    ) => Promise<unknown>;
  }): ToolDefinition<TArgs>;

  /**
   * Plugin context provided by OpenCode
   */
  export interface PluginContext {
    /** OpenCode client for session interactions */
    client: {
      session: {
        prompt: (options: {
          body: {
            parts: Array<{ type: "text"; text: string }>;
          };
        }) => Promise<unknown>;
      };
    };
    /** TUI utilities */
    tui: {
      showToast: (options: {
        body: {
          message: string;
          variant: "info" | "success" | "warning" | "error";
        };
      }) => Promise<void>;
    };
    /** Bun shell for running commands */
    $: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<{
      stdout: string;
      stderr: string;
      exitCode: number;
    }>;
    /** Current working directory */
    directory: string;
    /** Git worktree info */
    worktree: {
      root: string;
      isClean: boolean;
    };
  }

  /**
   * Plugin definition - the main export of a plugin
   */
  export type Plugin = (ctx: PluginContext) => Promise<{
    tool: {
      [key: string]: ToolDefinition;
    };
  }>;
}
