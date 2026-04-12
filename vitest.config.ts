import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "apps/**/tests/**/*.test.ts",
      "packages/agents/tests/**/*.test.ts",
      "packages/connectors/tests/**/*.test.ts",
      "packages/contracts/tests/**/*.test.ts",
      "packages/db/tests/**/*.test.ts",
      "packages/matching/tests/**/*.test.ts",
      "packages/memory/tests/**/*.test.ts",
      "packages/policy/tests/**/*.test.ts",
      "packages/workflow/tests/**/*.test.ts"
    ],
    environment: "node",
    hookTimeout: 120_000,
    testTimeout: 120_000,
    exclude: [".next/**", ".omx/**", "**/node_modules/**", "osint-skill-main/**"]
  }
});
