import { SourceMap } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { BuildResult, Metafile, OutputFile } from "esbuild";
import { toRootPath } from "../compiler/plugin.ts";

export type StackMap = (stack: string) => Promise<string>;

type Mapped = BuildResult<{ metafile: true; write: false }>;

interface StackMapOptions {
  root: string;
  metafile: Metafile;
  files: readonly OutputFile[];
  mapped(): Promise<Mapped>;
}

const frame = /file:\/\/[^\s()]+?\.mjs(?=:\d+:\d+)/g;
const position = /:(\d+):(\d+)/y;

const withoutHashes = (text: string): string => text.replace(/-[A-Z0-9]{8}\.mjs/g, "-HASH.mjs");

const keyOf = ({ entryPoint, inputs }: Metafile["outputs"][string]): string => JSON.stringify([entryPoint, Object.keys(inputs)]);

function pathOf(url: string): string | undefined {
  try {
    return fileURLToPath(url);
  } catch {
    return undefined;
  }
}

export function createStackMap({ root, metafile, files, mapped }: StackMapOptions): StackMap {
  const texts = new Map(files.map((file) => [toRootPath(root, file.path), file]));
  const maps = new Map<string, SourceMap | undefined>();
  let twin: Promise<Mapped> | undefined;

  const mapOf = (output: string, { metafile: made, outputFiles }: Mapped): SourceMap | undefined => {
    if (maps.has(output)) return maps.get(output);
    const key = keyOf(metafile.outputs[output] as Metafile["outputs"][string]);
    const same = Object.entries(made.outputs).find(([path, other]) => path.endsWith(".mjs") && keyOf(other) === key)?.[0];
    const find = (path: string): string | undefined => outputFiles.find((file) => toRootPath(root, file.path) === path)?.text;
    const code = same === undefined ? undefined : find(same);
    const map = same === undefined ? undefined : find(`${same}.map`);
    const agrees = code !== undefined && map !== undefined && withoutHashes(code) === withoutHashes(texts.get(output)?.text ?? "");
    const found = agrees ? new SourceMap(JSON.parse(map)) : undefined;
    maps.set(output, found);
    return found;
  };

  const place = (output: string, line: number, column: number, from: Mapped): string | undefined => {
    const entry = mapOf(output, from)?.findEntry(line - 1, column - 1);
    if (entry === undefined || !("originalSource" in entry)) return undefined;
    const source = toRootPath(root, resolve(root, dirname(output), decodeURIComponent(entry.originalSource)));
    return `${source}:${entry.originalLine + 1}:${entry.originalColumn + 1}`;
  };

  return async (stack) => {
    const found = [...stack.matchAll(frame)].flatMap((match) => {
      const path = pathOf(match[0]);
      const output = path === undefined ? undefined : toRootPath(root, path);
      return output !== undefined && texts.has(output) ? [{ start: match.index, end: match.index + match[0].length, output }] : [];
    });
    if (found.length === 0) return stack;
    twin ??= mapped();
    let from: Mapped;
    try {
      from = await twin;
    } catch {
      return stack;
    }
    let text = "";
    let at = 0;
    for (const { start, end, output } of found) {
      position.lastIndex = end;
      const [all = "", line, column] = position.exec(stack) ?? [];
      const to = place(output, Number(line), Number(column), from);
      if (to === undefined) continue;
      text += stack.slice(at, start) + to;
      at = end + all.length;
    }
    return text + stack.slice(at);
  };
}
