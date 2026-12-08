// Smoke tests for the slide decks. BASE_URL picks the site under test:
//   npx playwright test                                  # live site
//   BASE_URL=http://127.0.0.1:4000 npx playwright test   # local build (bundle exec jekyll serve, or any static server on _site)
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  outputDir: "test-results",
  use: {
    baseURL: process.env.BASE_URL || "https://chrisdeso.com",
    // the decks are 16:9; 1600x900 shows the rtpscope stage at 1:1 and BirdCLEF's 1280x720 at 1.25
    viewport: { width: 1600, height: 900 },
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 900 } } }],
});
