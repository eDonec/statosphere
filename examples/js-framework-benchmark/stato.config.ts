import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  entry: "file",
  base: process.env.EXAMPLE_BASE ?? "/",
});
