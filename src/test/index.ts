import { type Diagnostic, format } from "../compiler/diagnostics/index.ts";
import { sourceOf } from "../cli/commands/build.ts";
import { createContext, finish, type RenderContext, RenderProblem, stateOf } from "../render/context.ts";
import { Html, write } from "../render/html.ts";
import { clientEntry } from "./hook.ts";
import { componentOf, nameOf, testedSite } from "./registry.ts";

export interface Capture {
  component: string;
  values: readonly unknown[];
}

export interface AttachTarget {
  getAttribute(name: string): string | null;
}

export interface Rendered {
  html: string;
  live: readonly string[];
  captures: readonly Capture[];
}

function printed(root: string, diagnostics: readonly Diagnostic[]): string {
  return diagnostics.map((diagnostic) => format(diagnostic, sourceOf(root, diagnostic.file))).join("\n");
}

async function text(html: Html, ctx: RenderContext, root: string): Promise<string> {
  try {
    return await write(html.html, ctx);
  } catch (error) {
    if (error instanceof RenderProblem) throw new Error(printed(root, [error.diagnostic]));
    throw error;
  }
}

export async function render(html: Html): Promise<Rendered> {
  const { root, info } = testedSite();
  if (!(html instanceof Html)) throw new TypeError("`render` takes one piece of JSX, such as `render(<Counter start={5} />)`.");
  const ctx = createContext(info);
  const { html: finished, usage } = finish(ctx, await text(html, ctx, root));
  const errors = usage.diagnostics.filter(({ severity }) => severity === "error");
  if (errors.length > 0) throw new Error(printed(root, errors));
  if (usage.diagnostics.length > 0) process.stderr.write(printed(root, usage.diagnostics));
  const live = usage.components.flatMap(({ id }) => nameOf(id) ?? []);
  return {
    html: finished,
    live: [...new Set(live)].sort(),
    captures: stateOf(ctx).captures.flatMap(({ component, json }) => {
      const name = component === undefined ? undefined : nameOf(component);
      return name === undefined ? [] : [{ component: name, values: JSON.parse(json) as unknown[] }];
    }),
  };
}

export async function attach(element: AttachTarget, component: (props: never) => unknown): Promise<void> {
  testedSite();
  const known = componentOf(component);
  const url = known === undefined ? undefined : clientEntry(known.id);
  if (known === undefined || url === undefined) throw new Error(`\`${component.name}\` is not a live component, so it has no client function to attach.`);
  if (element.getAttribute("data-c") !== known.id) {
    throw new Error(`The element is not the root of a \`${known.name}\`. Put the HTML that \`render\` gives for it into the document, and pass the element with \`data-c="${known.id}"\`.`);
  }
  const { default: run } = (await import(url)) as { default: (root: unknown) => void };
  run(element);
}
