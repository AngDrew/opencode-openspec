# opencode-openspec

OpenSpec spec-driven development plugin for OpenCode.

## Overview

This plugin brings OpenSpec workflow capabilities directly into OpenCode, providing both agent skills and custom tools for managing spec-driven development projects.

## Features

- **7 Agent Skills**: Natural language workflows for all OpenSpec operations
- **7 Custom Tools**: Programmatic access for scripts and automation
- **Native Integration**: Works entirely within OpenCode (no external dependencies)
- **Ralph Loop**: Batch task processing with progress tracking
- **Workspace Management**: Initialize, list, view, and archive changes

## Installation

### npm Installation

```bash
npm install opencode-openspec
```

### OpenCode Configuration

Add to your OpenCode configuration file:

```json
// ~/.config/opencode/opencode.json
{
  "plugin": ["opencode-openspec"]
}
```

### Requirements

- OpenCode >= 1.0.110
- Node.js >= 18.0.0
- TypeScript >= 5.0.0

## Quick Start

### 1. Initialize OpenSpec Workspace

```bash
# Via natural language
User: initialize openspec workspace

# Via direct tool call
User: run tool openspec_init
```

### 2. Create a New Change

```bash
# Via natural language
User: create new change for add-authentication

# Via direct tool call
User: run tool openspec_new with changeId="add-authentication", type="feature"
```

### 3. Fast-Forward Scaffold

```bash
# Via natural language
User: fast-forward the add-authentication change

# Via direct tool call
User: run tool openspec_ff with changeId="add-authentication"
```

### 4. Apply Changes (Ralph Loop)

```bash
# Via natural language
User: apply the add-authentication change with batch size 3

# Via direct tool call
User: run tool openspec_apply with changeId="add-authentication", count=3
```

### 5. Archive Completed Change

```bash
# Via natural language
User: archive the add-authentication change

# Via direct tool call
User: run tool openspec_archive with changeId="add-authentication"
```

## Usage Examples

### Listing Changes and Specs

**Natural Language:**
```
User: list all my openspec changes
Agent: Found 3 active changes and 2 archived changes

User: show archived changes
Agent: (calls openspec_list with showArchived=true)

User: find changes related to auth
Agent: (calls openspec_list with filter="auth")
```

**Direct Tool Access:**
```javascript
// List all active changes
openspec_list({})

// List with archived
openspec_list({ showArchived: true })

// Filter by name
openspec_list({ filter: "auth" })
```

### Viewing Change Details

**Natural Language:**
```
User: show me the add-auth change
Agent: Displays change details, tasks, and completion status

User: what is the status of api-refactor?
Agent: Shows tasks completed, remaining, and artifacts
```

**Direct Tool Access:**
```javascript
// View specific change
openspec_view({ changeId: "add-auth" })
```

### Creating Changes

Change IDs must be in kebab-case (lowercase letters, numbers, and hyphens).

**Valid change IDs:**
- `add-authentication`
- `fix-login-bug`
- `api-refactor-v2`

**Invalid change IDs:**
- `AddAuth` (must be lowercase)
- `fix--bug` (no consecutive hyphens)
- `123-feature` (must start with letter)

**Natural Language:**
```
User: create a feature change called add-oauth-support
User: start a new fix for login-timeout-bug
User: create docs change for api-documentation
```

**Direct Tool Access:**
```javascript
// Create feature change (default type)
openspec_new({ changeId: "add-oauth" })

// Create with specific type
openspec_new({ 
  changeId: "fix-timeout", 
  type: "fix" 
})

// Available types: "feature" | "fix" | "refactor" | "docs" | "test"
```

### Applying Changes with Ralph Loop

The Ralph loop processes tasks in batches, automatically marking them complete.

**Batch Processing:**
```
User: apply the add-auth change
Agent: Processes 1 task at a time (default)

User: apply add-auth with 5 tasks per batch
Agent: Processes 5 tasks at once

User: apply all remaining tasks for api-refactor
Agent: Continues from where it left off
```

**Progress Tracking:**
- Shows toast notifications for each batch
- Reports completed and failed tasks
- Stops on errors with detailed messages
- Updates tasks.md automatically

**Direct Tool Access:**
```javascript
// Default: 1 task per batch
openspec_apply({ changeId: "add-auth" })

// Custom batch size (1-50)
openspec_apply({ 
  changeId: "add-auth", 
  count: 5 
})
```

### Archiving Changes

**Normal Archive (requires all tasks complete):**
```
User: archive the add-auth change
```

**Force Archive (incomplete tasks allowed):**
```
User: force archive api-refactor
Agent: Archives even with incomplete tasks
```

**Direct Tool Access:**
```javascript
// Normal archive
openspec_archive({ changeId: "add-auth" })

// Force archive
openspec_archive({ 
  changeId: "add-auth", 
  force: true 
})
```

## Complete Workflow Example

Here is a complete example from initialization to archiving:

```bash
# Step 1: Initialize workspace
User: initialize openspec in my project

# Step 2: Create a new feature
User: create change add-user-profile

# Step 3: Fast-forward to generate artifacts
User: fast-forward add-user-profile
# Creates: proposal.md, design.md, tasks.md, specs/specs.md

# Step 4: Review tasks
User: view the add-user-profile change
# Shows all pending tasks

# Step 5: Apply changes
User: apply add-user-profile with batch size 2
# Processes tasks 2 at a time

# Step 6: Check progress
User: view add-user-profile
# Shows completed vs pending tasks

# Step 7: Continue if needed
User: apply add-user-profile
# Continues with remaining tasks

# Step 8: Archive when done
User: archive add-user-profile
# Moves to openspec/changes/archive/
```

## Available Skills

Skills provide natural language interfaces to the tools:

| Skill | Description | Trigger Phrases |
|-------|-------------|-----------------|
| `openspec-list` | List changes and specs | "list changes", "show specs" |
| `openspec-view` | View change details | "view change", "show details" |
| `openspec-init` | Initialize workspace | "init openspec", "setup workspace" |
| `openspec-new` | Create new change | "new change", "create change" |
| `openspec-ff` | Fast-forward scaffold | "fast forward", "generate artifacts" |
| `openspec-apply` | Apply changes | "apply change", "run ralph loop" |
| `openspec-archive` | Archive change | "archive change", "move to archive" |

## Available Tools

Tools provide programmatic access for scripts and automation:

| Tool | Description | Args |
|------|-------------|------|
| `openspec_list` | List changes and specs | `showArchived?: boolean`, `filter?: string` |
| `openspec_view` | View change details | `changeId: string` |
| `openspec_init` | Initialize workspace | `force?: boolean` |
| `openspec_new` | Create new change | `changeId: string`, `type?: string` |
| `openspec_ff` | Fast-forward scaffold | `changeId: string` |
| `openspec_apply` | Apply tasks | `changeId: string`, `count?: number` |
| `openspec_archive` | Archive change | `changeId: string`, `force?: boolean` |

### Tool Return Types

All tools return a standard response object:

```typescript
{
  success: boolean;      // Whether the operation succeeded
  error?: string;        // Error message if failed
  // ... tool-specific fields
}
```

### openspec_list Returns

```typescript
{
  success: boolean;
  changes: ChangeInfo[];    // Active/archived changes
  specs: SpecInfo[];        // Available specs
  totalActive: number;
  totalArchived: number;
  totalSpecs: number;
  error?: string;
}
```

### openspec_view Returns

```typescript
{
  success: boolean;
  change: {
    id: string;
    path: string;
    isActive: boolean;
    isScaffoldOnly: boolean;
    hasTasks: boolean;
    completedTasks: number;
    totalTasks: number;
    summary: string;        // Proposal summary
    artifacts: string[];    // List of files
  };
  tasks: Task[];           // Parsed tasks with status
  error?: string;
}
```

### openspec_apply Returns

```typescript
{
  success: boolean;
  status: "complete" | "partial" | "error";
  changeId: string;
  processed: number;       // Number of batches processed
  message: string;
  results: TaskResult[];   // Per-batch results
  error?: string;
}
```

## Development

### Setup

```bash
# Clone the repository
git clone https://github.com/AngDrew/opencode-openspec.git
cd opencode-openspec

# Install dependencies
npm install

# Build the project
npm run build

# Run tests
npm test
```

### Build Commands

```bash
# Production build
npm run build

# Watch mode for development
npm run dev

# Run tests
npm test

# Compile and test
npm run test:compile
```

### Project Structure

```
opencode-openspec/
├── src/
│   ├── index.ts          # Plugin entry point
│   ├── types.ts          # Shared TypeScript types
│   ├── tools/            # Tool implementations
│   │   ├── list.ts
│   │   ├── view.ts
│   │   ├── init.ts
│   │   ├── newChange.ts
│   │   ├── fastForward.ts
│   │   ├── apply.ts
│   │   └── archive.ts
│   ├── utils/            # Utility functions
│   │   └── workspace.ts
│   └── skills/           # Skill definitions
│       ├── openspec-list/
│       ├── openspec-view/
│       ├── openspec-init/
│       ├── openspec-new/
│       ├── openspec-ff/
│       ├── openspec-apply/
│       └── openspec-archive/
├── dist/                 # Compiled output
├── test/                 # Test files
├── package.json
├── tsconfig.json
└── README.md
```

## TypeScript Types

The plugin exports these types for TypeScript projects:

```typescript
import type { 
  ChangeInfo,      // Change metadata
  SpecInfo,        // Spec metadata  
  Task,            // Task entry
  ApplyResult,     // Apply operation result
  TaskResult,      // Batch processing result
  PluginContext    // OpenCode plugin context
} from "opencode-openspec";
```

### ChangeInfo

```typescript
interface ChangeInfo {
  id: string;              // Change identifier
  path: string;            // Absolute path
  isActive: boolean;       // Not archived
  isScaffoldOnly: boolean; // Has .openspec.yaml only
  hasTasks: boolean;       // Has tasks.md
  completedTasks: number;  // Completed count
  totalTasks: number;      // Total count
}
```

### Task

```typescript
interface Task {
  id: string;         // Task identifier (e.g., "1.1")
  description: string;
  completed: boolean;
}
```

## Error Handling

All tools handle errors gracefully and return structured error responses:

```typescript
{
  success: false,
  error: "Descriptive error message",
  // Additional context depending on the error
}
```

Common error scenarios:
- **Workspace not initialized**: Run `openspec_init` first
- **Change not found**: Check the change ID exists
- **Already exists**: Use `force=true` to overwrite
- **Incomplete tasks**: Complete tasks or use `force=true` to archive

## Troubleshooting

### Plugin Not Loading

1. Check OpenCode version: `opencode --version`
2. Verify plugin is in config: `cat ~/.config/opencode/opencode.json`
3. Check for compilation errors: `npm run build`

### Tools Not Available

1. Ensure workspace is initialized: `openspec_init`
2. Check you're in the correct directory
3. Verify `openspec/` directory exists

### Ralph Loop Stops Unexpectedly

1. Check for syntax errors in the code being modified
2. Verify test commands are available (run `npm test` manually)
3. Review error messages in the toast notifications
4. Try smaller batch sizes (count=1)

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Ensure all tests pass: `npm test`
5. Submit a pull request

## License

MIT

## Repository

https://github.com/AngDrew/opencode-openspec

## Support

For issues and feature requests:
https://github.com/AngDrew/opencode-openspec/issues
