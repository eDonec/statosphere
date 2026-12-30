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
  lines: ReadonlyMap<string, readonly number[]>;
  mapped(): Promise<Mapped>;
}

// Before the name of a module that a plugin wrote in a namespace, which is no path.
export const writtenPrefix = "stato-written:";

const frame = /(file:\/\/\S+?\.mjs):(\d+):(\d+)/g;

const withoutHashes = (text: string): string => text.replace(/-[A-Z0-9]{8}\.mjs/g, "-HASH.mjs");

const keyOf = ({ entryPoint, inputs }: Metafile["outputs"][string]): string => JSON.stringify([entryPoint, Object.keys(inputs)]);

export function createStackMap({ root, metafile, files, lines, mapped }: StackMapOptions): StackMap {
  const texts = new Map(files.map((file) => [toRootPath(root, file.path), file]));
  const maps = new Map<string, SourceMap | undefined>();
  let twin: Promise<Mapped | undefined> | undefined;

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
    const entry = mapOf(output, from)?.findEntry(lines.get(output)?.[line - 1] ?? line - 1, column - 1);
    if (entry === undefined || !("originalSource" in entry)) return undefined;
    const original = decodeURIComponent(entry.originalSource);
    const written = original.indexOf(writtenPrefix);
    const source = written === -1 ? toRootPath(root, resolve(root, dirname(output), original)) : original.slice(written + writtenPrefix.length);
    return `${source}:${entry.originalLine + 1}:${entry.originalColumn + 1}`;
  };

  const outputOf = (url: string): string | undefined => {
    try {
      const output = toRootPath(root, fileURLToPath(url));
      return texts.has(output) ? output : undefined;
    } catch {
      return undefined;
    }
  };

  return async (stack) => {
    if (![...stack.matchAll(frame)].some(([, url = ""]) => outputOf(url) !== undefined)) return stack;
    twin ??= mapped().catch(() => undefined);
    const from = await twin;
    if (from === undefined) return stack;
    return stack.replace(frame, (all, url: string, line: string, column: string) => {
      const output = outputOf(url);
      return (output === undefined ? undefined : place(output, Number(line), Number(column), from)) ?? all;
    });
  };
}
