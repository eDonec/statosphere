import { stateOf } from "../render/context.ts";
import { escapeAttribute, Html } from "../render/html.ts";

/** The element of a hole. */
export interface HoleOptions {
  /**
   * The name of the element, one that can hold content.
   *
   * @default "div"
   */
  tag?: string;
  /** The class of the element. */
  class?: string;
}

const empty: ReadonlySet<string> = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr", "script", "style", "template", "textarea", "title", "noscript", "iframe"]);

/**
 * A value for a prop that takes JSX: an empty element where the editor puts something of its own, such as a field. Updates never touch what is in it.
 *
 * Use each name once in a mount. `onHoles` of `mount` gives the elements.
 *
 * More: `npx statosphere guide editor`.
 */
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
