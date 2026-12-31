import type { LibraryManifest } from "../build/library-manifest.ts";
import type { Usage } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";

export const comparison: { of?: (library: LibraryManifest, usage: Pick<Usage, "components" | "diagnostics">, isMount: boolean) => { found: Diagnostic[]; changed: Diagnostic[] } } = {};

export const readFrom = new WeakMap<Diagnostic, readonly unknown[]>();
