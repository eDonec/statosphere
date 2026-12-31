import type { CopiedRange } from "./splice.ts";

const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function writeVlq(value: number): string {
  let rest = value < 0 ? (-value << 1) | 1 : value << 1;
  let out = "";
  do {
    const digit = rest & 31;
    rest >>>= 5;
    out += digits[rest > 0 ? digit | 32 : digit];
  } while (rest > 0);
  return out;
}

export function readVlq(text: string): { value: number; length: number } {
  let value = 0;
  let length = 0;
  for (let digit = 32; (digit & 32) !== 0 && length < text.length; length++) {
    digit = digits.indexOf(text[length] as string);
    value |= (digit & 31) << (5 * length);
  }
  return { value: (value & 1) === 1 ? -(value >>> 1) : value >>> 1, length };
}

function positions(text: string): (offset: number) => { line: number; column: number } {
  const starts = [0];
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] as number) <= offset) low = middle;
      else high = middle - 1;
    }
    return { line: low, column: offset - (starts[low] as number) };
  };
}

export function sourceMap(name: string, source: string, code: string, ranges: readonly CopiedRange[]): string {
  const inSource = positions(source);
  const inCode = positions(code);
  const lines: string[][] = [[]];
  let column = 0;
  let sourceLine = 0;
  let sourceColumn = 0;
  const add = (output: number, original: number): void => {
    const to = inCode(output);
    const from = inSource(original);
    while (lines.length <= to.line) {
      lines.push([]);
      column = 0;
    }
    lines.at(-1)?.push(writeVlq(to.column - column) + writeVlq(0) + writeVlq(from.line - sourceLine) + writeVlq(from.column - sourceColumn));
    column = to.column;
    sourceLine = from.line;
    sourceColumn = from.column;
  };
  for (const range of ranges) {
    if (range.sourceStart === range.sourceEnd) add(range.outputStart, range.sourceStart);
    for (const word of source.slice(range.sourceStart, range.sourceEnd).matchAll(/[\w$]+|[^\s\w$]/g)) {
      add(range.outputStart + word.index, range.sourceStart + word.index);
    }
  }
  const mappings = lines.map((segments) => segments.join(",")).join(";");
  return JSON.stringify({ version: 3, sources: [name], sourcesContent: [source], names: [], mappings });
}

export function withSourceMap(name: string, source: string, code: string, ranges: readonly CopiedRange[]): string {
  const map = Buffer.from(sourceMap(name, source, code, ranges)).toString("base64");
  return `${code}\n//# sourceMappingURL=data:application/json;base64,${map}`;
}
