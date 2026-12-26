import { createHash } from "node:crypto";

// In plain characters, because one that is not makes the engine keep the whole page at two bytes a character.
export const headToken = "<!--stato-head-->";

export const assetKey = (path: string): string => createHash("sha256").update(path).digest("hex").slice(0, 12);

export const assetToken = (path: string): string => `\uE000a${assetKey(path)}\uE001`;

const unknownStart = /\uE000(?!(?:i[1-9][0-9]*|a[0-9a-f]{12})\uE001)/g;
const headPlace = /\uE000(?=h[1-9][0-9]*\uE001)/g;

// A value may hold the token of an id or an asset, which author code passes on as a string, and never one of a head.
export const inert = (text: string, character: string): string => (text.includes("\uE000") ? text.replace(unknownStart, character) : text);
export const withoutHeads = (text: string): string => text.replace(headPlace, "\uFFFD").replaceAll(headToken, "\uFFFD");

const safeInUrl = /[^A-Za-z0-9/._~-]/gu;

export const urlOfFile = (path: string): string =>
  path.replace(safeInUrl, (character) => [...Buffer.from(character)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join(""));
