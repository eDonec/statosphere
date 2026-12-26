import type { LoadOptions } from "../config/define.ts";

export const libraryManifestName = "stato-library.json";
export const libraryFormat = 1;

export interface LibraryComponent {
  name: string;
  file: string;
  chunk: string;
  imports: readonly string[];
  behaviour?: boolean;
}

export interface LibraryModule {
  stylesheets: readonly string[];
  // The length of each line of the source, for the place of an error.
  lines: string;
}

// `stato-library.json`. Every path but those of the author's source is inside the assets folder.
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
}

export const lineLengths = (source: string): string => source.split("\n").map((line) => line.length).join(" ");

export function placeOf({ lines }: LibraryModule, offset: number): { line: number; column: number } {
  let start = 0;
  const lengths = lines.split(" ").map(Number);
  for (const [index, length] of lengths.entries()) {
    if (offset <= start + length || index === lengths.length - 1) return { line: index + 1, column: Math.max(0, offset - start) + 1 };
    start += length + 1;
  }
  return { line: 1, column: 1 };
}
