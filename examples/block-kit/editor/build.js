import { cp, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const from = import.meta.dirname;
const to = join(from, "..", "published", "editor");

await mkdir(to, { recursive: true });
await build({
  entryPoints: { editor: join(from, "main.jsx") },
  bundle: true,
  format: "esm",
  tsconfigRaw: { compilerOptions: { jsx: "react-jsx", jsxImportSource: "react" } },
  define: { "process.env.NODE_ENV": '"development"' },
  outdir: to,
  logLevel: "warning",
});
for (const file of ["index.html", "canvas.html", "editor.css", "canvas.css"]) await cp(join(from, file), join(to, file));
await cp(join(from, "..", "dist", "_stato"), join(to, "_blocks"), { recursive: true });
