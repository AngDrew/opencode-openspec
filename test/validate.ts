/**
 * Simple validation test for OpenSpec plugin
 * Verifies all 7 tools are properly exported and can be instantiated
 */

import { OpenSpecPlugin } from "../src/index.js";

// Mock OpenCode context
const mockContext = {
  client: {
    session: {
      prompt: async () => "test",
    },
  },
  tui: {
    showToast: async () => {},
  },
  $: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
  directory: "/tmp/test",
  worktree: { root: "/tmp/test", isClean: true },
};

async function validatePlugin() {
  console.log("Validating OpenSpec Plugin...\n");

  try {
    // Initialize the plugin
    const plugin = await OpenSpecPlugin(mockContext);

    // Verify all 7 tools are registered
    const expectedTools = [
      "openspec_list",
      "openspec_view",
      "openspec_init",
      "openspec_new",
      "openspec_ff",
      "openspec_apply",
      "openspec_archive",
    ];

    let allPresent = true;

    for (const toolName of expectedTools) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((plugin.tool as any)[toolName]) {
        console.log(`✓ ${toolName} registered`);
      } else {
        console.log(`✗ ${toolName} NOT FOUND`);
        allPresent = false;
      }
    }

    console.log("\n" + "=".repeat(40));
    if (allPresent) {
      console.log("✓ All 7 tools successfully registered!");
      console.log("=".repeat(40));
      process.exit(0);
    } else {
      console.log("✗ Some tools are missing");
      process.exit(1);
    }
  } catch (error) {
    console.error("Validation failed:", error);
    process.exit(1);
  }
}

validatePlugin();
