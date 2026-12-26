import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["src/**/*.test.tsx"], execArgv: ["--import", "statosphere/register"], experimental: { viteModuleRunner: false } },
});
