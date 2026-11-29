import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  test: {
    environment: "node",

    include: [
      "tests/**/*.test.ts",
      "tests/**/*.test.tsx",
    ],

    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json"],
      include: ["lib/**/*.ts", "app/api/**/*.ts"],
      reportsDirectory: "./coverage",
    },
  },
});