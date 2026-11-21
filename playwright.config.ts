import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/browser",
  globalSetup: "./test/browser/hosts.ts",
  forbidOnly: process.env.CI !== undefined,
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
