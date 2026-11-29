import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  test: {
    environment: "node",
    clearMocks: true,

    include: [
      "tests/**/*.test.ts",
      "tests/**/*.test.tsx",
    ],

    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json"],
      include: [
        "src/lib/**/*.ts",
        "src/app/api/**/*.ts",
      ],
      reportsDirectory: "./coverage",
    },
  },
});