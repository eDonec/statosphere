import { stateOf } from "../render/context.ts";
import { escapeAttribute, Html } from "../render/html.ts";

export interface HoleOptions {
  tag?: string;
  class?: string;
}

const empty: ReadonlySet<string> = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr", "script", "style", "template", "textarea", "title", "noscript", "iframe"]);

export function hole(name: string, { tag = "div", class: classes }: HoleOptions = {}): Html {
  if (typeof name !== "string" || name === "") throw new TypeError("A hole needs a name, such as `hole(\"title\")`.");
  if (!/^[a-z][a-z0-9-]*$/.test(tag) || empty.has(tag)) throw new TypeError(`The hole \`${name}\` has the tag ${JSON.stringify(tag)}. It takes an element that can hold others, in small letters, such as "span".`);
  const attributes = `data-h="${escapeAttribute(name)}"${classes === undefined ? "" : ` class="${escapeAttribute(classes)}"`}`;
  return new Html((ctx, out) => {
    const { holes } = stateOf(ctx);
    if (holes === undefined) throw new Error(`The page holds the hole \`${name}\`. A hole is a place in an editor, so only \`mount\` renders one.`);
    if (holes.has(name)) throw new Error(`The hole \`${name}\` is rendered twice in one mount. Each hole of a mount has a name of its own.`);
    holes.add(name);
    out.add(`<${tag} ${attributes}></${tag}>`);
  });
}
