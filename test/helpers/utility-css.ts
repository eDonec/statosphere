export const utilityConfig = `import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const utilities = {
  name: "utilities",
  setup(build) {
    const src = join(build.initialOptions.absWorkingDir, "src");
    build.onLoad({ filter: /\\.css$/ }, ({ path }) => {
      const text = readFileSync(path, "utf8");
      if (!text.includes("@utilities")) return undefined;
      const found = new Set();
      for (const file of readdirSync(src, { recursive: true })) {
        if (!/\\.(tsx?|md)$/.test(file)) continue;
        for (const [, name] of readFileSync(join(src, file), "utf8").matchAll(/\\bu-([a-z]+)\\b/g)) found.add(name);
      }
      if (found.has("throw")) throw new Error("the utilities plugin threw");
      if (found.has("fail")) return { errors: [{ text: "the utilities plugin failed", location: { file: "src/site.css", line: 1, column: 0, lineText: "@utilities;" } }] };
      const rules = [...found].sort().map((name) => ".u-" + name + " { color: " + name + "; }").join("\\n");
      return { contents: text.replace("@utilities;", rules), loader: "css", resolveDir: dirname(path) };
    });
  },
};

const seeing = {
  name: "seeing",
  setup(build) {
    build.onResolve({ filter: /.*/ }, () => undefined);
  },
};

export default { site: "https://example.com", esbuildPlugins: [utilities, seeing] };
`;

export const utilityFiles: Readonly<Record<string, string>> = {
  "stato.config.ts": utilityConfig,
  "src/site.css": "@utilities;\nbody { margin: 0; }\n",
};
