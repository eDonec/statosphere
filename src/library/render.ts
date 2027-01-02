import { libraryFormat, type LibraryManifest, placeOf } from "../build/library-manifest.ts";
import type { SiteInfo } from "../build/protocol.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { print } from "../compiler/diagnostics/print.ts";
import { comparison } from "../render/comparison.ts";
import { createContext, type Finished, finish, RenderProblem, stateOf } from "../render/context.ts";
import { $k, write } from "../render/html.ts";
import { isPlace, urlOfFile } from "../render/tokens.ts";

/** The error of a component that cannot be rendered. Its message is that of the build. */
export class RenderPageError extends Error {
  /** The code of the diagnostic, such as `SS2022`. `npx statosphere guide <code>` explains it. */
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "RenderPageError";
    this.code = code;
  }
}

export type LibraryComponentFunction<Props extends object> = (props: Props) => unknown;

type Caller = "renderPage" | "mount";

const site: SiteInfo = { site: "", base: "/", urls: "directory", assetsDir: "", routes: [] };

export function addressOf(assets: unknown, caller: Caller): string {
  if (typeof assets === "string" && /^(?!\/\/)(?:https?:\/\/[A-Za-z0-9.:[\]-]+)?(?:\/[A-Za-z0-9._~%!$+=:@-]*)*$/.test(assets) && assets !== "" && URL.canParse(assets, "http://a")) return assets.endsWith("/") ? assets : `${assets}/`;
  throw new TypeError(`The option \`assets\` of ${caller} is ${JSON.stringify(assets) ?? "undefined"}. It must be the URL of the folder with the files of the library: a path that starts with "/", or an http or https address, with no query and no fragment.`);
}

export function checkLibrary(library: LibraryManifest, caller: Caller): void {
  if (typeof library?.format !== "number" || typeof library.components !== "object") throw new TypeError(`The first argument of ${caller} is not a stato-library.json, the file \`stato build\` writes beside the modules of a library.`);
  if (library.format !== libraryFormat) throw new Error(`The library \`${library.package}\` was written by another version of statosphere. Build it again with the version this program uses.`);
}

export function printed(library: LibraryManifest, diagnostic: Diagnostic): string {
  const module = Object.hasOwn(library.modules, diagnostic.file) ? library.modules[diagnostic.file] : undefined;
  const lines = module?.lines ?? library.kept?.lines[diagnostic.file] ?? library.unrun?.lines[diagnostic.file];
  const { line, column } = lines === undefined ? { line: 1, column: 1 } : placeOf({ lines }, diagnostic.start);
  return print(diagnostic, line, column);
}

function stop(library: LibraryManifest, diagnostics: readonly Diagnostic[]): void {
  const errors = diagnostics.filter(({ severity }) => severity === "error");
  if (errors[0] !== undefined) throw new RenderPageError(errors[0].code, errors.map((error) => printed(library, error)).join("\n"));
}

export interface RenderInput<Props extends object> {
  library: LibraryManifest;
  component: LibraryComponentFunction<Props>;
  props: Props;
  assets: string;
  holes?: Set<string>;
  idPrefix?: string;
}

export interface RenderedComponent extends Finished {
  modules: readonly string[];
  changed: readonly Diagnostic[];
}

export function renderComponent<Props extends object>({ library, component, props, assets, holes, idPrefix }: RenderInput<Props>): RenderedComponent | Promise<RenderedComponent> {
  const thing = holes === undefined ? "page" : "mount";
  const ctx = createContext(site, {
    get(key) {
      const file = Object.hasOwn(library.assets, key) ? library.assets[key] : undefined;
      return file === undefined ? undefined : assets + urlOfFile(file);
    },
  });
  const page = stateOf(ctx);
  page.holes = holes;
  const failed = (error: unknown): never => {
    if (error instanceof RenderProblem) stop(library, [error.diagnostic]);
    throw error;
  };
  const finished = (text: string): RenderedComponent => {
    const done = finish(ctx, text, idPrefix);
    for (const [name, file] of page.libraries) {
      if (name !== library.package) throw new Error(`The ${thing} holds a component of ${file} in the library \`${name}\`, and the manifest is that of \`${library.package}\`. Every component of a ${thing} comes from the library whose manifest is given.`);
    }
    const { found, changed } = comparison.of?.(library, done.usage, holes !== undefined) ?? { found: done.usage.diagnostics, changed: [] };
    stop(library, [...found, ...changed]);
    for (const file of page.stylesheets) {
      if (!Object.hasOwn(library.modules, file)) throw new Error(`The ${thing} holds a component of ${file}, which the library \`${library.package}\` does not list. Every component of a ${thing} comes from the library whose manifest is given.`);
    }
    for (const { id } of done.usage.components) {
      if (isPlace(id) || Object.hasOwn(library.components, id)) continue;
      const { name, file } = page.components.get(id) ?? { name: id, file: "" };
      throw new Error(`The ${thing} holds the live component \`${name}\` of ${file}, which the library \`${library.package}\` does not list. Every live component and behaviour of a ${thing} comes from the library whose manifest is given.`);
    }
    return { ...done, usage: { ...done.usage, diagnostics: found }, modules: [...page.stylesheets], changed };
  };
  let text: string | Promise<string>;
  try {
    text = write($k(component, props), ctx);
  } catch (error) {
    return failed(error);
  }
  return typeof text === "string" ? finished(text) : text.then(finished, failed);
}
