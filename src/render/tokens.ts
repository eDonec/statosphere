// In plain characters, because one that is not makes the engine keep the whole page at two bytes a character.
export const headToken = "<!--stato-head-->";

const unknownStart = /\uE000(?!(?:i[1-9][0-9]*|a[0-9a-f]{12})\uE001)/g;
const headPlace = /\uE000(?=h[1-9][0-9]*\uE001)/g;

// A value may hold the token of an id or an asset, which author code passes on as a string, and never one of a head.
export const inert = (text: string, character: string): string => (text.includes("\uE000") ? text.replace(unknownStart, character) : text);
export const withoutHeads = (text: string): string => text.replace(headPlace, "\uFFFD").replaceAll(headToken, "\uFFFD");

const utf8 = new TextEncoder();

export const byteLength = (text: string): number => utf8.encode(text).length;

const safeInUrl = /[^A-Za-z0-9/._~-]/gu;

export const urlOfFile = (path: string): string =>
  path.replace(safeInUrl, (character) => [...utf8.encode(character)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join(""));

// Whether an id is that of a place: a component that has a `load` and nothing to start, so no chunk either.
export const isPlace = (id: string): boolean => id.startsWith("-");

// Stands in the ids of a row template for the number of the row.
export const rowId = "-r0_";
