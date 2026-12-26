import { defineConfig } from "statosphere";

export default defineConfig({
  library: { entries: { index: "src/index.ts", editor: "src/editor.tsx" }, mount: true },
});
