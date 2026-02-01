import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import type { PluginContext } from "../types";
import {
  isInitialized,
  getChangesDir,
  fileExists,
  readFile,
  isScaffoldOnlyActiveChange,
} from "../utils/workspace";
import * as path from "path";

/**
 * Parse .openspec.yaml to get change type and schema
 */
async function parseOpenSpecYaml(changePath: string): Promise<{ schema?: string; type?: string; name?: string }> {
  const openSpecPath = path.join(changePath, ".openspec.yaml");
  try {
    const content = await readFile(openSpecPath);
    const result: { schema?: string; type?: string; name?: string } = {};

    const schemaMatch = content.match(/^schema:\s*(.+)$/m);
    if (schemaMatch) result.schema = schemaMatch[1].trim();

    const typeMatch = content.match(/^type:\s*(.+)$/m);
    if (typeMatch) result.type = typeMatch[1].trim();

    const nameMatch = content.match(/^name:\s*(.+)$/m);
    if (nameMatch) result.name = nameMatch[1].trim();

    return result;
  } catch {
    return {};
  }
}

/**
 * Generate proposal.md content
 */
function generateProposal(changeId: string, type: string): string {
  const typeLabel = type.charAt(0).toUpperCase() + type.slice(1);
  return `# Proposal: ${changeId}

## Overview

${typeLabel} implementation for ${changeId}.

## Goals

- [ ] Implement the proposed changes
- [ ] Ensure all requirements are met
- [ ] Test thoroughly

## Success Criteria

- All tasks in tasks.md are completed
- Code passes all tests
- Documentation is updated
`;
}

/**
 * Generate design.md content
 */
function generateDesign(changeId: string): string {
  return `# Design: ${changeId}

## Architecture

Describe the architecture and design decisions here.

## Components

- Component 1: Description
- Component 2: Description

## Data Flow

Describe how data flows through the system.

## Error Handling

Describe error handling strategy.
`;
}

/**
 * Generate tasks.md content based on schema
 */
function generateTasks(changeId: string, schema: string): string {
  if (schema === "spec-driven") {
    return `## 1. Project Setup

- [ ] 1.1 Set up project structure
- [ ] 1.2 Initialize dependencies
- [ ] 1.3 Configure build tools

## 2. Implementation

- [ ] 2.1 Create core functionality
- [ ] 2.2 Add error handling
- [ ] 2.3 Write tests

## 3. Verification

- [ ] 3.1 Run test suite
- [ ] 3.2 Check code coverage
- [ ] 3.3 Update documentation
`;
  }

  // Default tasks for other schemas
  return `## 1. Setup

- [ ] 1.1 Initialize project
- [ ] 1.2 Configure environment

## 2. Development

- [ ] 2.1 Implement core features
- [ ] 2.2 Add error handling
- [ ] 2.3 Write unit tests

## 3. Completion

- [ ] 3.1 Final verification
- [ ] 3.2 Documentation
`;
}

/**
 * Generate specs.md content
 */
function generateSpecs(changeId: string, type: string): string {
  return `---
title: ${changeId}
description: Specifications for ${changeId}
---

# Specifications: ${changeId}

## Context

Describe the context and background for this change.

### Requirement: Core Implementation

The system must implement the ${type} functionality as described in the proposal.

#### Verification

- [ ] Implementation matches requirements
- [ ] Tests pass successfully
- [ ] Documentation is complete
`;
}

/**
 * Fast-forward scaffold-only changes to create all artifacts
 * Generates proposal.md, design.md, tasks.md, and specs/specs.md from .openspec.yaml
 *
 * @param ctx - The plugin context containing directory, Bun shell ($), and TUI
 * @returns Tool definition for openspec_ff
 *
 * @example
 * ```typescript
 * // Fast-forward a scaffold-only change
 * openspec_ff({ changeId: "add-auth" })
 * ```
 */
export const ffTool = (ctx: PluginContext) => {
  return tool({
    description: "Fast-forward scaffold-only changes to create all artifacts",
    args: {
      changeId: z.string()
        .describe("The change identifier to fast-forward"),
    },
    async execute(args: { changeId: string }, _context: unknown) {
      const { directory, $, tui } = ctx;

      try {
        // Check if workspace is initialized
        const initialized = await isInitialized(directory);
        if (!initialized) {
          return {
            success: false,
            error: "OpenSpec workspace not initialized. Run 'openspec_init' first.",
            fastForwarded: false,
          };
        }

        const changesDir = getChangesDir(directory);
        const changePath = path.join(changesDir, args.changeId);

        // Check if change exists
        if (!(await fileExists(changePath))) {
          return {
            success: false,
            error: `Change "${args.changeId}" not found`,
            fastForwarded: false,
          };
        }

        // Check if it's scaffold-only
        const isScaffold = await isScaffoldOnlyActiveChange(changePath);
        if (!isScaffold) {
          return {
            success: false,
            error: `Change "${args.changeId}" is not scaffold-only. Fast-forward is only available for changes with only .openspec.yaml.`,
            fastForwarded: false,
          };
        }

        // Show toast
        await tui.showToast({
          body: {
            message: `Fast-forwarding change "${args.changeId}"...`,
            variant: "info",
          },
        });

        // Parse .openspec.yaml
        const openSpec = await parseOpenSpecYaml(changePath);
        const changeType = openSpec.type || "feature";
        const schema = openSpec.schema || "spec-driven";

        // Generate and write proposal.md
        const proposalContent = generateProposal(args.changeId, changeType);
        const proposalPath = path.join(changePath, "proposal.md");
        const proposalResult = await $`echo ${proposalContent} > ${proposalPath}`;
        if (proposalResult.exitCode !== 0) {
          throw new Error(`Failed to create proposal.md: ${proposalResult.stderr}`);
        }

        // Generate and write design.md
        const designContent = generateDesign(args.changeId);
        const designPath = path.join(changePath, "design.md");
        const designResult = await $`echo ${designContent} > ${designPath}`;
        if (designResult.exitCode !== 0) {
          throw new Error(`Failed to create design.md: ${designResult.stderr}`);
        }

        // Generate and write tasks.md
        const tasksContent = generateTasks(args.changeId, schema);
        const tasksPath = path.join(changePath, "tasks.md");
        const tasksResult = await $`echo ${tasksContent} > ${tasksPath}`;
        if (tasksResult.exitCode !== 0) {
          throw new Error(`Failed to create tasks.md: ${tasksResult.stderr}`);
        }

        // Generate and write specs.md in specs/ directory
        const specsContent = generateSpecs(args.changeId, changeType);
        const specsDir = path.join(changePath, "specs");
        const specsPath = path.join(specsDir, "specs.md");
        const specsResult = await $`echo ${specsContent} > ${specsPath}`;
        if (specsResult.exitCode !== 0) {
          throw new Error(`Failed to create specs/specs.md: ${specsResult.stderr}`);
        }

        // Show success toast
        await tui.showToast({
          body: {
            message: `Change "${args.changeId}" fast-forwarded successfully`,
            variant: "success",
          },
        });

        return {
          success: true,
          fastForwarded: true,
          changeId: args.changeId,
          path: changePath,
          createdArtifacts: [
            "proposal.md",
            "design.md",
            "tasks.md",
            "specs/specs.md",
          ],
          message: `Created all artifacts for "${args.changeId}". Use 'openspec_apply' to start implementing tasks.`,
        };
      } catch (error) {
        // Show error toast
        await tui.showToast({
          body: {
            message: `Failed to fast-forward change: ${error instanceof Error ? error.message : "Unknown error"}`,
            variant: "error",
          },
        });

        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error during fast-forward",
          fastForwarded: false,
        };
      }
    },
  });
};
