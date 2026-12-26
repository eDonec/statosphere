import { styleAttributeWarning } from "../build/csp.ts";
import { pageEntry } from "../build/entry.ts";
import { finalisePage } from "../build/finalise.ts";
import { libraryFormat, type LibraryManifest, placeOf } from "../build/library-manifest.ts";
import type { SiteInfo } from "../build/protocol.ts";
import { reflectScript } from "../build/reflect.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { print } from "../compiler/diagnostics/print.ts";
import { policyFor, policyProblem } from "../config/csp.ts";
import type { CspDirectives } from "../config/define.ts";
import { createContext, finish, RenderProblem, sourceHash, stateOf } from "../render/context.ts";
import { $k, write } from "../render/html.ts";
import { urlOfFile } from "../render/tokens.ts";

export interface RenderPageOptions {
  assets: string;
  csp?: CspDirectives | false;
}

export interface PageWarning {
  code: string;
  message: string;
}

export interface RenderedPage {
  html: string;
  files: readonly string[];
  warnings: readonly PageWarning[];
  policy: { scripts: readonly string[]; styles: readonly string[] };
}

export class RenderPageError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "RenderPageError";
    this.code = code;
  }
}

const site: SiteInfo = { site: "", base: "/", urls: "directory", assetsDir: "", routes: [] };

function addressOf(assets: unknown): string {
  if (typeof assets === "string" && /^(?!\/\/)(?:https?:\/\/[A-Za-z0-9.:[\]-]+)?(?:\/[A-Za-z0-9._~%!$*+,=:@-]*)*$/.test(assets) && assets !== "" && URL.canParse(assets, "http://a")) return assets.endsWith("/") ? assets : `${assets}/`;
  throw new TypeError(`The option \`assets\` of renderPage is ${JSON.stringify(assets) ?? "undefined"}. It must be the URL of the folder with the files of the library: a path that starts with "/", or an http or https address, with no query and no fragment.`);
}

function checkLibrary(library: LibraryManifest): void {
  if (typeof library?.format !== "number" || typeof library.components !== "object") throw new TypeError("The first argument of renderPage is not a stato-library.json, the file `stato build` writes beside the modules of a library.");
  if (library.format !== libraryFormat) throw new Error(`The library \`${library.package}\` was written by another version of statosphere. Build it again with the version this program uses.`);
}

function printed(library: LibraryManifest, diagnostic: Diagnostic): string {
  const module = Object.hasOwn(library.modules, diagnostic.file) ? library.modules[diagnostic.file] : undefined;
  const { line, column } = module === undefined ? { line: 1, column: 1 } : placeOf(module, diagnostic.start);
  return print(diagnostic, line, column);
}

function stop(library: LibraryManifest, diagnostics: readonly Diagnostic[]): void {
  const errors = diagnostics.filter(({ severity }) => severity === "error");
  if (errors[0] !== undefined) throw new RenderPageError(errors[0].code, errors.map((error) => printed(library, error)).join("\n"));
}

export async function renderPage<Props extends object>(
  library: LibraryManifest,
  component: (props: Props) => unknown,
  props: NoInfer<Props>,
  options: RenderPageOptions,
): Promise<RenderedPage> {
  checkLibrary(library);
  if (typeof component !== "function") throw new TypeError(`The second argument of renderPage is ${component === null ? "null" : typeof component}, not a component.`);
  const assets = addressOf(options?.assets);
  const { csp: given = false } = options;
  const problem = policyProblem(given);
  if (problem !== undefined) throw new TypeError(`The option \`csp\` of renderPage ${problem}.`);
  const csp = given === false ? false : { ...policyFor(assets), ...given };
  const urlOf = (file: string): string => assets + urlOfFile(file);

  const ctx = createContext(site, {
    get(key) {
      const file = Object.hasOwn(library.assets, key) ? library.assets[key] : undefined;
      return file === undefined ? undefined : urlOf(file);
    },
  });
  let text: string;
  try {
    text = await write($k(component, props), ctx);
  } catch (error) {
    if (error instanceof RenderProblem) stop(library, [error.diagnostic]);
    throw error;
  }
  const page = stateOf(ctx);
  const { html, usage, assets: written } = finish(ctx, text);
  stop(library, usage.diagnostics);

  const sheets = new Set<string>();
  for (const file of page.stylesheets) {
    if (!Object.hasOwn(library.modules, file)) throw new Error(`The page holds a component of ${file}, which the library \`${library.package}\` does not list. Every component of a page comes from the library whose manifest is given.`);
    for (const sheet of library.modules[file]?.stylesheets ?? []) sheets.add(sheet);
  }
  const stylesheets = library.stylesheets.filter((sheet) => sheets.has(sheet));
  const chunks = new Map<string, string>();
  const eager = new Set<string>();
  const imported = new Set<string>();
  const files = new Set([...stylesheets, ...[...written].map((key) => library.assets[key] as string)]);
  for (const { id, load } of usage.components) {
    const found = Object.hasOwn(library.components, id) ? library.components[id] : undefined;
    if (found === undefined) {
      const { name, file } = page.components.get(id) ?? { name: id, file: "" };
      throw new Error(`The page holds the live component \`${name}\` of ${file}, which the library \`${library.package}\` does not list. Every live component and behaviour of a page comes from the library whose manifest is given.`);
    }
    chunks.set(id, urlOf(found.chunk));
    for (const file of [found.chunk, ...found.imports]) files.add(file);
    if (load !== "eager") continue;
    eager.add(found.chunk);
    for (const file of found.imports) imported.add(file);
  }
  for (const file of files) for (const used of Object.hasOwn(library.uses, file) ? (library.uses[file] ?? []) : []) files.add(used);

  const [file = component.name] = page.stylesheets;
  const entry = pageEntry(usage.components, chunks, library.load);
  const finished = finalisePage(html, usage, {
    stylesheets: stylesheets.map(urlOf),
    layout: file,
    file,
    expectedLayout: file,
    document: component.name,
    preloads: [...imported].filter((chunk) => !eager.has(chunk)).sort().map(urlOf),
    entry,
    csp,
  });
  if (!finished.ok) throw new RenderPageError(finished.diagnostic.code, printed(library, finished.diagnostic));
  const blocked = styleAttributeWarning(csp, { url: component.name, html: finished.html, file });
  const warnings = [...usage.diagnostics, ...(blocked === undefined ? [] : [blocked])];
  const scripts = [reflectScript(usage.reflected), entry ?? ""].filter((script) => script !== "").map(sourceHash);
  return {
    html: finished.html,
    files: [...files].sort(),
    warnings: warnings.map((warning) => ({ code: warning.code, message: printed(library, warning) })),
    policy: { scripts: [...new Set([...scripts, ...usage.inline.scripts])].sort(), styles: usage.inline.styles },
  };
}
