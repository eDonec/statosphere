import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  base: process.env.EXAMPLE_BASE ?? "/",
});
