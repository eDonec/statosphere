import { styleAttributeWarning } from "../build/csp.ts";
import { pageEntry } from "../build/entry.ts";
import { finalisePage } from "../build/finalise.ts";
import { inlineHashes, sourceHash } from "../build/hash.ts";
import type { LibraryComponent, LibraryManifest } from "../build/library-manifest.ts";
import { reflectScript } from "../build/reflect.ts";
import { arrangedFor, loadsFor } from "../build/start-order.ts";
import { unrunOn, type UnrunPart } from "../build/unrun.ts";
import { policyFor, policyProblem } from "../config/csp.ts";
import type { CspDirectives } from "../config/define.ts";
import { isPlace, urlOfFile } from "../render/tokens.ts";
import { addressOf, checkLibrary, printed, renderComponent, RenderPageError } from "./render.ts";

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

export async function renderPage<Props extends object>(
  library: LibraryManifest,
  component: (props: Props) => unknown,
  props: NoInfer<Props>,
  options: RenderPageOptions,
): Promise<RenderedPage> {
  checkLibrary(library, "renderPage");
  if (typeof component !== "function") throw new TypeError(`The second argument of renderPage is ${component === null ? "null" : typeof component}, not a component.`);
  const assets = addressOf(options?.assets, "renderPage");
  const { csp: given = false } = options;
  const problem = policyProblem(given);
  if (problem !== undefined) throw new TypeError(`The option \`csp\` of renderPage ${problem}.`);
  const csp = given === false ? false : { ...policyFor(assets), ...given };
  const urlOf = (file: string): string => assets + urlOfFile(file);

  const { html, usage, inline, assets: written, modules, changed } = await renderComponent({ library, component, props, assets });

  const sheets = new Set<string>();
  for (const file of modules) for (const sheet of library.modules[file]?.stylesheets ?? []) sheets.add(sheet);
  const stylesheets = library.stylesheets.filter((sheet) => sheets.has(sheet));
  const chunks = new Map<string, string>();
  const eager = new Set<string>();
  const imported = new Set<string>();
  const imports = new Map<string, readonly string[]>();
  const files = new Set([...stylesheets, ...[...written].map((key) => library.assets[key] as string)]);
  for (const { id, load } of usage.components) {
    if (isPlace(id)) continue;
    const found = library.components[id] as LibraryComponent;
    chunks.set(id, urlOf(found.chunk));
    imports.set(urlOf(found.chunk), found.imports.map(urlOf));
    for (const file of [found.chunk, ...found.imports]) files.add(file);
    if (load !== "eager") continue;
    eager.add(found.chunk);
    for (const file of found.imports) imported.add(file);
  }
  for (const file of files) for (const used of Object.hasOwn(library.uses, file) ? (library.uses[file] ?? []) : []) files.add(used);

  const [file = component.name] = modules;
  const hashed = { ...usage, inline: inlineHashes(inline) };
  const { first, apart } = arrangedFor(library, usage.components);
  const order = { first: first.map(urlOf), apart: new Set([...apart].map(urlOf)) };
  const entry = pageEntry(usage.components, chunks, library.load, { branches: usage.branches, shared: usage.shared, nested: usage.nested, imports, ...order });
  const finished = finalisePage(html, hashed, {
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
  const { unrun } = library;
  const ids = usage.components.flatMap(({ id, inner = [] }) => [id, ...inner]);
  const missed = unrun === undefined ? [] : unrunOn([...new Set(ids)].flatMap((id) => (Object.hasOwn(unrun.parts, id) ? [unrun.parts[id] as UnrunPart] : [])), loadsFor(library, usage.components, false));
  const warnings = [...usage.diagnostics, ...changed, ...missed, ...(blocked === undefined ? [] : [blocked])];
  const scripts = [reflectScript(usage.reflected), entry ?? "", finished.wait].filter((script) => script !== "").map(sourceHash);
  return {
    html: finished.html,
    files: [...files].sort(),
    warnings: warnings.map((warning) => ({ code: warning.code, message: printed(library, warning) })),
    policy: { scripts: [...new Set([...scripts, ...hashed.inline.scripts])].sort(), styles: hashed.inline.styles },
  };
}
