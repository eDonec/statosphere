import type { ClientBuild } from "../build/client-graph.ts";
import type { LoadConfig } from "../build/entry.ts";
import type { Usage } from "../build/protocol.ts";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { ComponentModel, Range } from "../compiler/analyse/model.ts";
import type { LiveComponent } from "../compiler/plugin.ts";
import { escapeAttribute } from "../render/html.ts";
import type { ShownError } from "./events.ts";

export interface PageComponent {
  url: string;
  code: string;
  eager: boolean;
}

export interface Explained {
  name: string;
  file: string;
  bytes: number;
  captures: readonly string[];
}

export interface PageInfo {
  server: string;
  version: number;
  html: string;
  components: Readonly<Record<string, PageComponent>>;
  load?: LoadConfig;
  errors: readonly ShownError[];
  explain?: Readonly<Record<string, Explained>>;
}

export function pageComponents(usage: Usage, client: ClientBuild): Record<string, PageComponent> {
  return Object.fromEntries(
    usage.components.map(({ id }): [string, PageComponent] => [
      id,
      {
        url: client.chunks.get(id) ?? "",
        code: client.codes.get(id) ?? "",
        eager: usage.components.some((component) => component.id === id && component.load === "eager"),
      },
    ]),
  );
}

export function entryModule(info: PageInfo, clientUrl: string): string {
  const imports = Object.entries(info.components)
    .filter(([, { eager }]) => eager)
    .map(([id, { url }], index) => ({ id, name: `c${index}`, url }));
  return [
    `import { start } from ${JSON.stringify(clientUrl)};`,
    ...imports.map(({ name, url }) => `import ${name} from ${JSON.stringify(url)};`),
    `start(${JSON.stringify(info)}, { ${imports.map(({ id, name }) => `${JSON.stringify(id)}: ${name}`).join(", ")} });`,
    "",
  ].join("\n");
}

export function messagePage(title: string, text: string, entry?: string): string {
  const script = entry === undefined ? "" : `<script type="module" src="${entry}"></script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeAttribute(title)}</title>${script}</head><body><h1>${escapeAttribute(title)}</h1><pre>${escapeAttribute(text)}</pre></body></html>`;
}

export function findComponent(models: ReadonlyMap<string, Analysis>, id: string): { analysis: Analysis; component: ComponentModel } | undefined {
  for (const analysis of models.values()) {
    const component = analysis.model.components.find((candidate) => candidate.live && candidate.id === id);
    if (component !== undefined) return { analysis, component };
  }
  return undefined;
}

export function captureNames({ analysis, component }: { analysis: Analysis; component: ComponentModel }): string[] {
  const textOf = ({ start, end }: Range): string => analysis.source.slice(start, end);
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  return [...captures.map(({ expression }) => textOf(expression)), ...component.projections.map(({ source }) => `the rows of ${textOf(source)}`)];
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
