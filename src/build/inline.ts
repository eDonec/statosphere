import { posix } from "node:path";
import { build } from "esbuild";

const wrap = (code: string): string => `document.addEventListener("readystatechange",()=>{"use strict";${code}\n},{once:!0});`;

// The text stands inside a <script>, where these two would end it or change how it is read.
const inert = (code: string): string => code.trim().replace(/<(?=!--|\/script)/gi, "\\x3C");

export async function inlineScript(entry: string, chunks: ReadonlyMap<string, { contents: Uint8Array }>, target: string): Promise<string> {
  const result = await build({
    stdin: { contents: entry, loader: "js" },
    bundle: true,
    format: "iife",
    minify: true,
    platform: "browser",
    target,
    write: false,
    logLevel: "silent",
    plugins: [
      {
        name: "statosphere-chunks",
        setup(chunk) {
          chunk.onResolve({ filter: /.*/ }, ({ path, importer, namespace }) => {
            const url = path.startsWith(".") && namespace === "chunk" ? posix.join(posix.dirname(importer), path) : path;
            if (chunks.has(url)) return { path: url, namespace: "chunk" };
            throw new Error(`Client code imports ${JSON.stringify(path)} from the network, which a page with scripts: "inline" cannot do.`);
          });
          chunk.onLoad({ filter: /.*/, namespace: "chunk" }, ({ path }) => ({ contents: chunks.get(path)?.contents ?? "", loader: "js" }));
        },
      },
    ],
  });
  return wrap(inert(result.outputFiles[0]?.text ?? ""));
}
