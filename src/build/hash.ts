import { createHash } from "node:crypto";
import type { InlineTexts } from "../render/context.ts";
import { byCodeUnit } from "../router/routes.ts";
import type { Usage } from "./protocol.ts";

// A browser hashes the text it parsed, whose parser turns every line ending into one newline and a NUL into U+FFFD.
export function sourceHash(text: string): string {
  return `'sha256-${createHash("sha256").update(text.replace(/\r\n?/g, "\n").replaceAll("\0", "\uFFFD")).digest("base64")}'`;
}

const hashes = (texts: readonly string[]): string[] => [...new Set(texts.map(sourceHash))].sort(byCodeUnit);

export const inlineHashes = ({ scripts, styles }: InlineTexts): Usage["inline"] => ({ scripts: hashes(scripts), styles: hashes(styles) });
