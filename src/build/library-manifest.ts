import type { Reading } from "../render/readings.ts";
import type { LoadOptions } from "../config/define.ts";
import type { UnrunPart } from "./unrun.ts";

export const libraryManifestName = "stato-library.json";
export const libraryFormat = 2;

export interface LibraryComponent {
  name: string;
  file: string;
  chunk: string;
  imports: readonly string[];
  behaviour?: boolean;
  runs?: readonly string[];
  apart?: readonly string[];
  place?: number;
  places?: readonly number[];
}

export interface LibraryModule {
  stylesheets: readonly string[];
  lines: string;
}

export interface LibraryMount {
  frame: string;
  chunks: Readonly<Record<string, string>>;
}

export interface LibraryValues {
  names: Readonly<Record<string, readonly string[]>>;
  reads: Readonly<Record<string, Readonly<Record<string, readonly Reading[]>>>>;
  runs: Readonly<Record<string, readonly string[]>>;
  lines: Readonly<Record<string, string>>;
}

/** The `stato-library.json` that the build of a library writes. Give it whole to `renderPage` or `mount`. */
export interface LibraryManifest {
  format: number;
  package: string;
  assetsDir: string;
  components: Readonly<Record<string, LibraryComponent>>;
  modules: Readonly<Record<string, LibraryModule>>;
  stylesheets: readonly string[];
  assets: Readonly<Record<string, string>>;
  uses: Readonly<Record<string, readonly string[]>>;
  load: LoadOptions;
  mount?: LibraryMount;
  kept?: LibraryValues;
  unrun?: { parts: Readonly<Record<string, UnrunPart>>; lines: Readonly<Record<string, string>> };
}

export const lineLengths = (source: string): string => source.split("\n").map((line) => line.length).join(" ");

export function placeOf({ lines }: Pick<LibraryModule, "lines">, offset: number): { line: number; column: number } {
  let [line, start] = [1, 0];
  for (const length of lines.split(" ").slice(0, -1).map(Number)) {
    if (offset <= start + length) break;
    start += length + 1;
    line += 1;
  }
  return { line, column: offset - start + 1 };
}
