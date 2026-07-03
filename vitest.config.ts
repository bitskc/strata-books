import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["**/*.test.ts"],
    // Dummy connection string so modules that import the db pool load without
    // throwing. The pg Pool connects lazily (only on first query), and unit
    // tests never issue one, so no real connection is attempted.
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://test:test@127.0.0.1:5432/strata_test",
      JWT_SECRET: process.env.JWT_SECRET ?? "test-secret",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "shared"),
    },
  },
});
