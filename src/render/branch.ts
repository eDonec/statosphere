import ss1120 from "../compiler/diagnostics/ss1120.ts";
import { $marks, inTemplate, noteMade, type RenderContext, reportOnce, stateOf, templateOf } from "./context.ts";
import { guarded, hiddenError } from "./hidden.ts";
import { $t, add, type Html, join, map, type Part } from "./html.ts";
import { type Scan, scan, type Tag } from "./scan.ts";
import { Refusal } from "./refusal.ts";

export interface Side {
  marker: string;
  // The highest marker number written inside this side.
  last: number;
  name: string;
  start: number;
  end: number;
  // The marker attributes of a side that is a component, which writes its own element.
  mark?: readonly string[];
  html(on: boolean): Html | Promise<Html>;
}

function shapeOf({ top, loose, closed }: Scan): string | undefined {
  if (top.length > 1) return `${top.length} elements`;
  if (top.length === 0) return loose ? "no element, only text" : "nothing";
  if (loose) return "one element with text or a comment beside it";
  return closed ? undefined : "an element that is never closed";
}

const isRootOf = (id: string) => ({ attributes }: Tag): boolean => attributes.get("data-c") === id || attributes.get("data-b")?.split(" ").includes(id) === true;

function foreignPart({ tags }: Scan, side: Side): "marker" | undefined {
  const owner = side.marker.replace(/[0-9]+$/, "");
  const first = Number(side.marker.slice(owner.length));
  const isOwn = (value: string): boolean => {
    const number = value.slice(owner.length);
    return value.startsWith(owner) && /^[0-9]+$/.test(number) && first <= Number(number) && Number(number) <= side.last;
  };
  // The template of a component with no element of its own stands before what it holds, not around it.
  const isOwned = (tag: Tag, id: string): boolean =>
    tag.within.some(isRootOf(id)) || tags.slice(0, tags.indexOf(tag)).some((other) => other.name === "template" && isRootOf(id)(other) && other.within.every((outer, at) => tag.within[at] === outer));
  const isFound = (tag: Tag): boolean =>
    ["data-r", "data-t", "data-o"].every((name) => {
      const marker = tag.attributes.get(name);
      return marker === undefined || isOwn(marker) || isOwned(tag, marker.replace(/\.?[0-9]+$/, ""));
    });
  return tags.every(isFound) ? undefined : "marker";
}

function writeSide(ctx: RenderContext, file: string, at: string, side: Side, on: boolean, standing: boolean, holds: boolean, html: string): string {
  const found = scan(html);
  const shape = shapeOf(found);
  const part = foreignPart(found, side);
  if (shape !== undefined) reportOnce(ctx, { code: ss1120.code, severity: "error", file, start: side.start, end: side.end, message: ss1120.message(side.name, shape), fix: ss1120.fix(side.name, shape) });
  if (part === "marker" && !holds) {
    throw new Refusal(`${file}:${at}: \`<${side.name}>\` is a branch of a condition on state and holds an element that another component changes, given in a way the compiler does not follow. Give it as JSX in the children or an attribute of this component.`);
  }
  if (found.tags.some(({ attributes }) => attributes.has("data-c") && (!on || [...attributes.keys()].some((name) => /^data-l(-|$)/.test(name))))) stateOf(ctx).branches = true;
  if (!on) noteMade(ctx, found.tags);
  let text = html;
  const root = found.top[0];
  if (side.mark !== undefined && root !== undefined && shape === undefined && (part === undefined || holds)) {
    if (root.attributes.has("data-r")) {
      throw new Refusal(`${file}:${at}: \`<${side.name}>\` is a branch and returns an element that this component already binds, and an element has one marker. Write that element as the branch itself.`);
    }
    text = html.slice(0, root.end) + side.mark.join("") + html.slice(root.end);
  }
  if (on && !standing) return text;
  return (on ? text : "") + $marks(ctx, `<template data-t="${side.marker}">${on ? "" : text}</template>`);
}

// A side that is not shown is written into a template.
const hidden = (part: Part): Part => (typeof part === "string" ? part : (at, out) => add(part, inTemplate(at, templateOf(at) ?? { lists: [], ids: true }), out));

export function $b(ctx: RenderContext, file: string, at: string, active: number, sides: readonly Side[], standing = false, bare = false, holds = false): Part {
  if (bare) return $t(sides[active]?.html(true));
  return join(
    sides.map((side, index) => {
      const on = index === active;
      const fail = (error: unknown): never => {
        throw on ? error : hiddenError(error, `${file}:${at}: \`<${side.name}>\` in this branch`, "A side is rendered by the build whether or not it is shown, so everything it reads must have a value while it is hidden too, as in `user?.name`.");
      };
      return map(guarded(() => (on ? $t(side.html(on)) : hidden($t(side.html(on)))), fail), (html) => writeSide(ctx, file, at, side, on, standing, holds, html));
    }),
  );
}
