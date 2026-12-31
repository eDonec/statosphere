import type { Moved, Traced } from "../render/changed.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import type { Route } from "../router/routes.ts";

export type Request =
  | { id: number; kind: "import"; url: string; noted: readonly string[]; near?: readonly string[] | undefined }
  | { id: number; kind: "load"; url: string; site: SiteInfo; noted: readonly string[]; near?: readonly string[] | undefined; alone?: Alone | undefined }
  | { id: number; kind: "moved"; among?: readonly string[] | undefined }
  | { id: number; kind: "trace"; url: string; noted: readonly string[]; keys: readonly string[]; declarations: readonly string[]; alone?: Alone | undefined }
  | { id: number; kind: "paths"; route: string }
  | { id: number; kind: "render"; route: string; index: number }
  | { id: number; kind: "renderFile"; route: string; index: number; pages?: readonly BuiltPage[] };

export interface Alone {
  route: string;
  files: readonly string[];
  module: string;
  layouts: readonly string[];
}

export interface SiteInfo {
  site: string;
  base: string;
  urls: "directory" | "file";
  assetsDir: string;
  routes: readonly Route[];
  redirects?: Readonly<Record<string, string>>;
}

export interface BuiltPage {
  route: string;
  url: string;
  params: Readonly<Record<string, string>>;
}

export type Response =
  | { id: number; ok: true; kind: "import" }
  | { id: number; ok: true; kind: "moved"; moved: readonly Moved[] }
  | { id: number; ok: true; kind: "trace"; seen: Traced }
  | { id: number; ok: true; kind: "load"; heap: number; changed: readonly string[]; isTouched: boolean }
  | { id: number; ok: true; kind: "paths"; params: readonly Record<string, string>[]; ms?: number }
  | { id: number; ok: true; kind: "render"; html: string; usage: PageUsage }
  | { id: number; ok: true; kind: "renderFile"; body: string | Uint8Array }
  | { id: number; ok: false; error: WorkerError };

export interface Link {
  href: string;
  attribute: string;
  file: string;
  start: number;
}

export interface Usage {
  // `inner` holds the ids of the components that such a root shares its element with.
  components: readonly { id: string; load: string; inner?: readonly string[] }[];
  branches: boolean;
  shared: boolean;
  nested: boolean;
  // The lists whose rows may hold an id, and whether the finished template of one does.
  numbered: readonly (readonly [marker: string, holds: boolean])[];
  // Where a behaviour stands around another root in a side or a row that the browser makes: every root in one.
  made: readonly string[];
  stylesheets: readonly string[];
  head: string;
  reflected: readonly string[];
  links: readonly Link[];
  captures: readonly { component: string; bytes: number }[];
  inline: { scripts: readonly string[]; styles: readonly string[] };
  diagnostics: readonly Diagnostic[];
}

export interface PageUsage extends Usage {
  captureGzipBytes: number;
}

export interface WorkerError {
  message: string;
  stack: string;
  diagnostic?: Diagnostic;
}
