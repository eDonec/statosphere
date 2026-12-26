import { createHash } from "node:crypto";

export const assetKey = (path: string): string => createHash("sha256").update(path).digest("hex").slice(0, 12);

export const assetToken = (path: string): string => `\uE000a${assetKey(path)}\uE001`;
