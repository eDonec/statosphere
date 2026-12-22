import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/browser",
  globalSetup: "./test/browser/hosts.ts",
  forbidOnly: process.env.CI !== undefined,
  testIgnore: "edit-time.spec.ts",
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    {
      name: "edit-time",
      testMatch: "edit-time.spec.ts",
      testIgnore: [],
      dependencies: ["chromium", "firefox", "webkit"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
