export interface CopiedRange {
  sourceStart: number;
  sourceEnd: number;
  outputStart: number;
}

export interface Splice {
  copy(start: number, end: number): void;
  insert(text: string, mapTo?: number): void;
  glue(mapTo: number | undefined): number | undefined;
  finish(): { text: string; ranges: readonly CopiedRange[] };
}

export interface Choice<C> {
  condition: C;
  yes: number | Choice<C>;
  no: number | Choice<C>;
}

// The number of the side a branch shows, as an expression that asks its conditions in order.
export function writeIndex<C>(out: Splice, found: number | Choice<C>, write: (condition: C) => void): void {
  if (typeof found === "number") {
    out.insert(String(found));
    return;
  }
  out.insert("(");
  write(found.condition);
  out.insert(") ? ");
  writeIndex(out, found.yes, write);
  out.insert(" : ");
  writeIndex(out, found.no, write);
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
      const before = glue;
      glue = mapTo;
      return before;
    },
    finish() {
      return { text: chunks.join(""), ranges };
    },
  };
}
