import { printed } from "../cli/commands/build.ts";
import { createContext, finish, type RenderContext, RenderProblem } from "../render/context.ts";
import { Html, write } from "../render/html.ts";
import { clientEntry } from "./hook.ts";
import { componentOf, nameOf, testedSite } from "./registry.ts";

/** The data that the page carries for the script of one component. */
export interface Capture {
  /** The name of the component. */
  component: string;
  /** The values. One that may be `undefined` is in an array of its own. */
  values: readonly unknown[];
}

/** The element that `attach` takes. */
export interface AttachTarget {
  /** The value of an attribute, as in the DOM. */
  getAttribute(name: string): string | null;
}

/** What `render` gives. */
export interface Rendered {
  /** The HTML that a build writes. */
  html: string;
  /** The names of the components that ship a script, sorted. An empty list proves that none does. */
  live: readonly string[];
  /** The data that the page carries for the browser. */
  captures: readonly Capture[];
}

async function text(html: Html, ctx: RenderContext, root: string): Promise<string> {
  try {
    return await write(html.html, ctx);
  } catch (error) {
    if (error instanceof RenderProblem) throw new Error(printed(root, [error.diagnostic]));
    throw error;
  }
}

/**
 * Renders a piece of JSX as a build does. It rejects with the message of the build where a component would stop it.
 *
 * More: `npx statosphere guide testing`.
 *
 * @example
 * ```tsx
 * const { html, live } = await render(<Counter start={5} />);
 * ```
 */
export async function render(html: Html): Promise<Rendered> {
  const { root, info } = testedSite();
  if (!(html instanceof Html)) throw new TypeError("`render` takes one piece of JSX, such as `render(<Counter start={5} />)`.");
  const ctx = createContext(info);
  const { html: finished, usage, captured } = finish(ctx, await text(html, ctx, root));
  const errors = usage.diagnostics.filter(({ severity }) => severity === "error");
  if (errors.length > 0) throw new Error(printed(root, errors));
  if (usage.diagnostics.length > 0) process.stderr.write(printed(root, usage.diagnostics));
  const live = usage.components.flatMap(({ id }) => nameOf(id) ?? []);
  return {
    html: finished,
    live: [...new Set(live)].sort(),
    captures: captured().flatMap(({ component, json }) => {
      const name = nameOf(component);
      return name === undefined ? [] : [{ component: name, values: JSON.parse(json) as unknown[] }];
    }),
  };
}

/**
 * Starts the script of a live component on its root element. It needs a DOM, such as that of jsdom.
 *
 * Attach each live component inside it as well, the outer one first.
 *
 * More: `npx statosphere guide testing`.
 *
 * @example
 * ```tsx
 * await attach(root, Counter);
 * ```
 */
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
