import { createHash } from "node:crypto";

export const headToken = "\uE000head\uE001";

// The place of the address of an asset, which a library does not know until a page is rendered.
export const assetKey = (path: string): string => createHash("sha256").update(path).digest("hex").slice(0, 12);

export const assetToken = (path: string): string => `\uE000a${assetKey(path)}\uE001`;

const safeInUrl = /[^A-Za-z0-9/._~-]/gu;

export const urlOfFile = (path: string): string =>
  path.replace(safeInUrl, (character) => [...Buffer.from(character)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join(""));
