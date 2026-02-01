/**
 * Test suite for OpenSpec plugin tools
 * Tests all 7 tools with a sample OpenSpec workspace
 */

import * as fs from "fs/promises";
import * as path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_DIR = path.join(__dirname, "test-workspace");

// Mock OpenCode context
const mockContext = {
  client: {
    session: {
      prompt: async (options: { body: { parts: Array<{ type: "text"; text: string }> } }) => {
        console.log("  [Mock AI Response]", options.body.parts[0]?.text?.substring(0, 50) + "...");
        return "Completed: 1.1";
      },
    },
  },
  tui: {
    showToast: async (options: { body: { message: string; variant: string } }) => {
      console.log(`  [Toast:${options.body.variant}] ${options.body.message}`);
    },
  },
  $: async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const cmd = strings.reduce((acc, str, i) => acc + str + (values[i] || ""), "");
    console.log(`  [Shell] ${cmd}`);
    try {
      // Execute using Node's child_process for testing
      const { execSync } = await import("child_process");
      const result = execSync(cmd, { encoding: "utf8", cwd: TEST_DIR });
      return { stdout: result, stderr: "", exitCode: 0 };
    } catch (error) {
      return { stdout: "", stderr: String(error), exitCode: 1 };
    }
  },
  directory: TEST_DIR,
  worktree: {
    root: TEST_DIR,
    isClean: true,
  },
};

async function cleanup() {
  try {
    await fs.rm(TEST_DIR, { recursive: true, force: true });
    console.log("✓ Cleaned up test workspace");
  } catch {
    // Ignore errors
  }
}

async function setup() {
  await cleanup();
  await fs.mkdir(TEST_DIR, { recursive: true });
  console.log("✓ Created test workspace");
}

async function testTool(name: string, toolFn: Function, args: unknown) {
  console.log(`\nTesting: ${name}`);
  try {
    const tool = toolFn(mockContext);
    const result = await tool.execute(args, { directory: TEST_DIR });
    if (result && typeof result === "object" && "success" in result && !result.success) {
      console.log(`  ✗ Failed: ${(result as { error?: string }).error || "Unknown error"}`);
      return false;
    }
    console.log(`  ✓ Success`);
    return true;
  } catch (error) {
    console.log(`  ✗ Error: ${error instanceof Error ? error.message : "Unknown error"}`);
    return false;
  }
}

async function runTests() {
  console.log("=".repeat(60));
  console.log("OpenSpec Plugin Tool Tests");
  console.log("=".repeat(60));

  await setup();

  // Dynamic imports after setup (use .js extension for ES modules)
  const { initTool } = await import("../src/tools/init.js");
  const { listTool } = await import("../src/tools/list.js");
  const { newTool } = await import("../src/tools/newChange.js");
  const { viewTool } = await import("../src/tools/view.js");
  const { ffTool } = await import("../src/tools/fastForward.js");
  const { applyTool } = await import("../src/tools/apply.js");
  const { archiveTool } = await import("../src/tools/archive.js");

  const results: { name: string; passed: boolean }[] = [];

  // Test 1: init (workspace not initialized yet)
  results.push({
    name: "openspec_init",
    passed: await testTool("openspec_init", initTool, {}),
  });

  // Test 2: list (should show empty workspace)
  results.push({
    name: "openspec_list",
    passed: await testTool("openspec_list", listTool, {}),
  });

  // Test 3: new (create a test change)
  results.push({
    name: "openspec_new",
    passed: await testTool("openspec_new", newTool, { changeId: "test-change", type: "feature" }),
  });

  // Test 4: view (view the test change)
  results.push({
    name: "openspec_view (scaffold-only)",
    passed: await testTool("openspec_view", viewTool, { changeId: "test-change" }),
  });

  // Test 5: ff (fast-forward the change)
  results.push({
    name: "openspec_ff",
    passed: await testTool("openspec_ff", ffTool, { changeId: "test-change" }),
  });

  // Test 6: view (view the change with artifacts)
  results.push({
    name: "openspec_view (with artifacts)",
    passed: await testTool("openspec_view", viewTool, { changeId: "test-change" }),
  });

  // Test 7: apply (run Ralph loop on one task)
  results.push({
    name: "openspec_apply",
    passed: await testTool("openspec_apply", applyTool, { changeId: "test-change", count: 1 }),
  });

  // Test 8: archive (force archive incomplete change)
  results.push({
    name: "openspec_archive",
    passed: await testTool("openspec_archive", archiveTool, { changeId: "test-change", force: true }),
  });

  // Test 9: list (should show archived)
  results.push({
    name: "openspec_list (with archived)",
    passed: await testTool("openspec_list", listTool, { showArchived: true }),
  });

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("Test Summary");
  console.log("=".repeat(60));

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  results.forEach((r) => {
    console.log(`${r.passed ? "✓" : "✗"} ${r.name}`);
  });

  console.log("\n" + "-".repeat(60));
  console.log(`Total: ${results.length} tests`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log("-".repeat(60));

  await cleanup();

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((error) => {
  console.error("Test suite failed:", error);
  process.exit(1);
});
