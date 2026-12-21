import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // The editor draft suite interacts with File/URL and mocked browser
    // globals. Vitest's fork workers can remain alive after that suite has
    // completed, while the thread pool tears down deterministically. Keep
    // the runner on threads so the full suite reports and exits reliably.
    pool: "threads",
  },
});
