import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@orcamento-familiar/contracts": resolve(import.meta.dirname, "contracts/src/index.ts"),
      "@": resolve(import.meta.dirname, "web/src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
