import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests run against the development build, which carries the mocks.
  define: { FAA_INCLUDE_MOCKS: "true" },
  test: {
    // Only the project's own tests. Other folders (such as an agent's
    // temp_agent_scripts/ holding a clone of Mastodon) may carry test files of
    // their own that are not meant to run here.
    include: ["tests/**/*.test.{ts,mjs}"],
    environment: "happy-dom",
    environmentOptions: {
      happyDOM: {
        url: "https://mastodon.archive.org",
      },
    },
    typecheck: {
      tsconfig: "./tsconfig.test.json",
    },
  },
});
