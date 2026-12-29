import { voidElements } from "../compiler/html-tables.ts";

export interface Tag {
  name: string;
  attributes: ReadonlyMap<string, string>;
  // Where an attribute can be added: before the `>` or `/>` that ends the tag.
  end: number;
  inert: boolean;
  within: readonly Tag[];
}

export interface Scan {
  top: readonly Tag[];
  tags: readonly Tag[];
  loose: boolean;
  closed: boolean;
}

const textElements: ReadonlySet<string> = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes"]);
const foreign: ReadonlySet<string> = new Set(["svg", "math"]);

const tagForm = /<(\/?)([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/y;
const attributeForm = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attributesOf(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, name = "", double, single, bare] of text.matchAll(attributeForm)) {
    found.set(name.toLowerCase(), double ?? single ?? bare ?? "");
  }
  return found;
}

// With `until` it stops at the first tag that fits, so `loose` and `closed` speak of the text up to there.
export function scan(html: string, until?: (tag: Tag) => boolean): Scan {
  const top: Tag[] = [];
  const tags: Tag[] = [];
  const open: Tag[] = [];
  let loose = false;
  let at = 0;
  while (at < html.length) {
    const next = html.indexOf("<", at);
    const stop = next === -1 ? html.length : next;
    if (open.length === 0 && html.slice(at, stop).trim() !== "") loose = true;
    if (next === -1) break;
    if (html.startsWith("<!--", next)) {
      const end = html.indexOf("-->", next + 4);
      if (open.length === 0) loose = true;
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    tagForm.lastIndex = next;
    const match = tagForm.exec(html);
    if (match === null) {
      if (open.length === 0) loose = true;
      at = next + 1;
      continue;
    }
    at = tagForm.lastIndex;
    const [, slash, written = "", text = "", self = ""] = match;
    const name = written.toLowerCase();
    if (slash === "/") {
      const opened = open.findLastIndex((outer) => outer.name === name);
      if (opened === -1) loose ||= open.length === 0;
      else open.length = opened;
      continue;
    }
    const closing = self !== "" && !/=\s*[^\s"']+$/.test(text);
    const tag: Tag = { name, attributes: attributesOf(closing ? text : text + self), end: at - (closing ? 2 : 1), inert: open.some((outer) => outer.name === "template"), within: [...open] };
    tags.push(tag);
    if (until?.(tag) === true) break;
    if (open.length === 0) top.push(tag);
    const inForeign = foreign.has(name) || open.some((outer) => foreign.has(outer.name));
    if (voidElements.has(name) || (closing && inForeign)) continue;
    open.push(tag);
    if (textElements.has(name)) {
      const close = new RegExp(`</${name}`, "gi");
      close.lastIndex = at;
      at = close.exec(html)?.index ?? html.length;
    }
  }
  return { top, tags, loose, closed: open.length === 0 };
}
