/**
 * Shared TypeScript types for the OpenSpec OpenCode plugin
 */

// Re-export PluginContext from the official plugin SDK
export type { PluginContext } from "@opencode-ai/plugin";

/**
 * Information about an OpenSpec change
 */
export interface ChangeInfo {
  /** Unique identifier for the change */
  id: string;
  /** Absolute path to the change directory */
  path: string;
  /** Whether the change is active (not archived) */
  isActive: boolean;
  /** Whether the change only has scaffolding (no tasks) */
  isScaffoldOnly: boolean;
  /** Whether the change has tasks */
  hasTasks: boolean;
  /** Number of completed tasks */
  completedTasks: number;
  /** Total number of tasks */
  totalTasks: number;
}

/**
 * Information about an OpenSpec specification
 */
export interface SpecInfo {
  /** Unique identifier for the spec */
  id: string;
  /** Absolute path to the spec file */
  path: string;
  /** Spec title from frontmatter */
  title: string;
  /** Spec description */
  description: string;
}

/**
 * Task entry from tasks.md
 */
export interface Task {
  /** Task identifier (e.g., "1.4", "2.1") */
  id: string;
  /** Task description */
  description: string;
  /** Whether the task is completed */
  completed: boolean;
}

/**
 * Result from applying a change
 */
export interface ApplyResult {
  /** Status of the apply operation */
  status: "complete" | "partial" | "error";
  /** Number of tasks processed */
  processed?: number;
  /** Message describing the result */
  message?: string;
  /** Detailed results for each batch */
  results?: TaskResult[];
}

/**
 * Result from processing a batch of tasks
 */
export interface TaskResult {
  /** Index of the batch */
  batchIndex: number;
  /** Task IDs in this batch */
  tasks: string[];
  /** IDs of completed tasks */
  completed: string[];
  /** Status of this batch */
  status: "success" | "error";
  /** Error message if status is error */
  error?: string;
}
