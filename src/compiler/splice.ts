export interface CopiedRange {
  sourceStart: number;
  sourceEnd: number;
  outputStart: number;
}

export interface Splice {
  copy(start: number, end: number): void;
  insert(text: string, mapTo?: number): void;
  glue(mapTo: number | undefined): void;
  finish(): { text: string; ranges: readonly CopiedRange[] };
}

export function createSplice(source: string): Splice {
  const chunks: string[] = [];
  const ranges: CopiedRange[] = [];
  let length = 0;
  let glue: number | undefined;
  return {
    copy(start, end) {
      if (start < 0 || end < start || end > source.length) {
        throw new Error(`Cannot copy [${start}, ${end}) of a source of ${source.length} characters.`);
      }
      if (start === end) return;
      ranges.push({ sourceStart: start, sourceEnd: end, outputStart: length });
      chunks.push(source.slice(start, end));
      length += end - start;
    },
    insert(text, mapTo = glue) {
      if (mapTo !== undefined) ranges.push({ sourceStart: mapTo, sourceEnd: mapTo, outputStart: length });
      chunks.push(text);
      length += text.length;
    },
    glue(mapTo) {
      glue = mapTo;
    },
    finish() {
      return { text: chunks.join(""), ranges };
    },
  };
}
