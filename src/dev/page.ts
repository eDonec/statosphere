import type { ClientBuild } from "../build/client-graph.ts";
import type { CssBuild } from "../build/css-graph.ts";
import { type FinaliseOptions, finalisePage, type FinaliseResult } from "../build/finalise.ts";
import type { Usage } from "../build/protocol.ts";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { ComponentModel } from "../compiler/analyse/model.ts";
import type { LiveComponent } from "../compiler/plugin.ts";
import { escapeAttribute } from "../render/html.ts";
import type { Route } from "../router/routes.ts";
import type { ShownError } from "./events.ts";

export interface PageComponent {
  url: string;
  code: string;
}

export interface Explained {
  name: string;
  file: string;
  bytes: number;
  load: string;
  captures: readonly string[];
}

export interface PageInfo {
  server: string;
  version: number;
  html: string;
  components: Readonly<Record<string, PageComponent>>;
  errors: readonly ShownError[];
  explain?: Readonly<Record<string, Explained>>;
}

export function pageComponents(usage: Usage, client: ClientBuild): Record<string, PageComponent> {
  return Object.fromEntries(
    usage.components.map(({ id }): [string, PageComponent] => [id, { url: client.chunks.get(id) ?? "", code: client.codes.get(id) ?? "" }]),
  );
}

export function finaliseDevPage(
  html: string,
  usage: Usage,
  options: Pick<FinaliseOptions, "layout" | "expectedLayout"> & { route: Route; css: CssBuild; entry?: string },
): FinaliseResult {
  return finalisePage(html, usage, {
    stylesheets: options.css.stylesheets(options.route, usage.stylesheets),
    layout: options.layout,
    file: options.route.file,
    expectedLayout: options.expectedLayout,
    preloads: [],
    entry: options.entry === undefined ? undefined : { src: options.entry },
  });
}

export function entryModule(info: PageInfo, clientUrl: string): string {
  const imports = Object.entries(info.components).map(([id, { url }], index) => ({ id, name: `c${index}`, url }));
  return [
    `import { start } from ${JSON.stringify(clientUrl)};`,
    ...imports.map(({ name, url }) => `import ${name} from ${JSON.stringify(url)};`),
    `start(${JSON.stringify(info)}, { ${imports.map(({ id, name }) => `${JSON.stringify(id)}: ${name}`).join(", ")} });`,
    "",
  ].join("\n");
}

export function messagePage(title: string, text: string, entry: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeAttribute(title)}</title><script type="module" src="${entry}"></script></head><body><h1>${escapeAttribute(title)}</h1><pre>${escapeAttribute(text)}</pre></body></html>`;
}

export function findComponent(models: ReadonlyMap<string, Analysis>, id: string): { analysis: Analysis; component: ComponentModel } | undefined {
  for (const analysis of models.values()) {
    const component = analysis.model.components.find((candidate) => candidate.live && candidate.id === id);
    if (component !== undefined) return { analysis, component };
  }
  return undefined;
}

export function captureNames({ analysis, component }: { analysis: Analysis; component: ComponentModel }): string[] {
  return component.captures
    .filter((capture) => capture.scope === "instance")
    .sort((a, b) => a.slot - b.slot)
    .map((capture) => analysis.source.slice(capture.expression.start, capture.expression.end));
}

const buildId = (id: string): string => id.slice(id.lastIndexOf("_") + 1);

export function buildForm(
  components: readonly LiveComponent[],
  models: ReadonlyMap<string, Analysis>,
): { components: LiveComponent[]; models: Map<string, Analysis> } {
  return {
    components: components.map((component) => ({ ...component, id: buildId(component.id) })),
    models: new Map(
      [...models].map(([file, analysis]) => [
        file,
        {
          ...analysis,
          model: {
            ...analysis.model,
            components: analysis.model.components.map((component) => ({ ...component, dev: false, id: buildId(component.id) })),
          },
        },
      ]),
    ),
  };
}
