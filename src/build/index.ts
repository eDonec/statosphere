import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { publicPath, toRootPath } from "../compiler/plugin.ts";
import { openSession, type Session } from "../compiler/ts/session.ts";
import { loadConfig } from "../config/load.ts";
import { discoverRoutes } from "../router/discover.ts";
import { buildClient, type ClientBuild } from "./client-graph.ts";
import { buildCss } from "./css-graph.ts";
import { pageEntry } from "./entry.ts";
import { finalisePage } from "./finalise.ts";
import { checkLinks } from "./links.ts";
import type { Link, SiteInfo, Usage } from "./protocol.ts";
import { createRenderPool, type RenderPool } from "./render-pool.ts";
import { type PageReport, pageScript, type Report } from "./report.ts";
import { cacheDir, createServerGraph, rootLayoutOf, type ServerGraph } from "./server-graph.ts";
import { listFiles, type OutputFile, publicClashes, removeLeftovers, writeOutput } from "./write.ts";

export interface BuildOptions {
  root: string;
  configPath?: string;
  workers?: number;
  renderTimeoutMs?: number;
  sourceMaps?: boolean;
}

export interface BuildResult {
  ok: boolean;
  diagnostics: readonly Diagnostic[];
  report: Report;
}

export const hasError = (diagnostics: readonly Diagnostic[]): boolean => diagnostics.some((d) => d.severity === "error");

function unique(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter((d) => {
    const key = JSON.stringify([d.code, d.file, d.start, d.end, d.message]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const failed = (diagnostics: readonly Diagnostic[]): BuildResult => ({ ok: false, diagnostics, report: { pages: [] } });

function pageChunks(client: ClientBuild | undefined, components: Usage["components"]): { eager: string[]; preloads: string[]; lazy: string[] } {
  const reach = (found: Usage["components"]): { entries: string[]; imported: string[] } => {
    const entries = [...new Set(found.flatMap(({ id }) => client?.chunks.get(id) ?? []))].sort();
    const imported = [...new Set(entries.flatMap((url) => client?.imports.get(url) ?? []))].filter((url) => !entries.includes(url)).sort();
    return { entries, imported };
  };
  const { entries, imported: preloads } = reach(components.filter(({ load }) => load === "eager"));
  const eager = [...entries, ...preloads];
  const later = reach(components.filter(({ load }) => load !== "eager"));
  return { eager, preloads, lazy: [...later.entries, ...later.imported].filter((url) => !eager.includes(url)) };
}

export async function build(options: BuildOptions): Promise<BuildResult> {
  const root = resolve(options.root);
  let session: Session | undefined;
  let graph: ServerGraph | undefined;
  let pool: RenderPool | undefined;
  try {
    const config = await loadConfig(root, options.configPath);
    const outDir = resolve(root, config.outDir);
    await removeLeftovers(outDir);

    const discovered = discoverRoutes(join(root, config.srcDir, "pages"), root);
    if (hasError(discovered.diagnostics)) return failed(discovered.diagnostics);
    const { routes } = discovered;

    session = openSession(join(root, "tsconfig.json"));
    graph = createServerGraph(config, routes, session, root);
    const server = await graph.rebuild();
    if (hasError(server.diagnostics)) return failed(server.diagnostics);
    const css = await buildCss(config, root, routes, server.modules);

    const site: SiteInfo = { site: config.site, base: config.base, urls: config.urls, assetsDir: config.assetsDir, routes };
    pool = createRenderPool({
      entryUrl: server.entryUrl,
      site,
      ...(options.workers === undefined ? {} : { workers: options.workers }),
      ...(config.workers === "auto" ? {} : { maxWorkers: config.workers }),
      ...(options.renderTimeoutMs === undefined ? {} : { renderTimeoutMs: options.renderTimeoutMs }),
    });
    const planned = await pool.paths();
    if (planned.diagnostics.length > 0) return failed(planned.diagnostics);
    const rendered = await pool.render();
    const files = await pool.renderFiles();

    const used = new Set(rendered.flatMap((page) => page.usage.components.map((component) => component.id)));
    const live = server.components.filter((component) => used.has(component.id));
    const client =
      live.length === 0
        ? undefined
        : await buildClient({ config, root, session, components: live, models: server.models, sourceMaps: options.sourceMaps ?? false });
    if (client !== undefined && hasError(client.diagnostics)) return failed(client.diagnostics);
    const prefix = publicPath(config.base);
    const serverAssets = new Set(server.assets.map((file) => file.path));
    const clientFiles = (client?.files ?? []).filter((file) => !serverAssets.has(file.path));
    const chunkFiles = new Map(clientFiles.map((file) => [prefix + file.path, file]));

    const rootLayout = rootLayoutOf(config, root, routes);
    const expectedLayout = `${toRootPath(root, join(root, config.srcDir, "pages"))}/_layout.tsx`;
    const linked = new Set<string>();
    const pages: { url: string; file: string; html: string; links: readonly Link[]; script: Pick<PageReport, "scriptBytes" | "scriptGzipBytes" | "chunks"> }[] = [];
    const finaliseDiagnostics: Diagnostic[] = [];
    const renderDiagnostics = rendered.flatMap((page) => page.usage.diagnostics);
    for (const page of rendered) {
      if (page.html === "" && hasError(page.usage.diagnostics)) continue;
      const stylesheets = css.stylesheets(page.route, page.usage.stylesheets);
      for (const url of stylesheets) linked.add(url);
      const layout = page.route.layouts[0] === rootLayout ? rootLayout : undefined;
      const entry = client === undefined ? undefined : pageEntry(page.usage.components, client.chunks, config.load);
      const { eager, preloads, lazy } = pageChunks(client, page.usage.components);
      const result = finalisePage(page.html, page.usage, {
        stylesheets,
        layout,
        file: page.route.file,
        expectedLayout,
        preloads,
        entry,
      });
      const filesOf = (urls: readonly string[]) => urls.flatMap((url) => chunkFiles.get(url) ?? []);
      const script = pageScript(entry, filesOf(eager), filesOf(lazy));
      if (result.ok) pages.push({ url: page.url, file: page.file, html: result.html, links: page.usage.links, script });
      else finaliseDiagnostics.push(result.diagnostic);
    }
    const early = unique([...renderDiagnostics, ...finaliseDiagnostics]);
    if (hasError(early)) return failed(early);

    const writtenCss = css.files.filter((file) => !file.path.endsWith(".css") || linked.has(prefix + file.path));
    const output: OutputFile[] = [
      ...pages.map((page) => ({ path: page.file, contents: page.html })),
      ...files.map((file) => ({ path: file.file, contents: file.body })),
      ...writtenCss,
      ...server.assets,
      ...clientFiles,
    ];
    const publicDir = resolve(root, config.publicDir);
    const publicFiles = listFiles(publicDir);
    const builtBy = new Map<string, string>([
      ...server.assets.map((file): [string, string] => [file.path, "the build of an imported asset"]),
      ...clientFiles.map((file): [string, string] => [file.path, "the client build"]),
      ...writtenCss.map((file): [string, string] => [file.path, "the CSS build"]),
      ...files.map((file): [string, string] => [file.file, `\`${file.route.file}\``]),
      ...rendered.map((page): [string, string] => [page.file, `\`${page.route.file}\``]),
    ]);
    const clashes = publicClashes(toRootPath(root, publicDir), publicFiles, builtBy);
    if (clashes.length > 0) return failed([...early, ...clashes]);
    const written = new Set([...output.map((file) => file.path), ...publicFiles]);
    const linkDiagnostics =
      config.links === "off"
        ? []
        : checkLinks(
            pages,
            {
              routes,
              urls: config.urls,
              base: config.base,
              assetsDir: config.assetsDir,
              written,
              redirects: Object.keys(config.redirects),
            },
            config.links === "warn" ? "warning" : "error",
          );
    const diagnostics = [...early, ...linkDiagnostics];
    if (hasError(diagnostics)) return failed(diagnostics);

    const byPath = new Map(output.map((file) => [file.path, file]));
    await writeOutput(outDir, publicDir, [...byPath.values()]);
    return {
      ok: true,
      diagnostics,
      report: {
        pages: pages.map((page) => ({
          url: page.url,
          file: page.file,
          htmlBytes: Buffer.byteLength(page.html),
          ...page.script,
          captures: [],
        })),
      },
    };
  } finally {
    await pool?.close();
    await graph?.close();
    session?.close();
    await rm(cacheDir(root), { recursive: true, force: true });
  }
}
