import ss1120 from "../compiler/diagnostics/ss1120.ts";
import ss1320 from "../compiler/diagnostics/ss1320.ts";
import { type RenderContext, stateOf } from "./context.ts";
import { Html, join, type Part } from "./html.ts";
import { type Scan, scan } from "./scan.ts";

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

function foreignPart({ tags }: Scan, side: Side): "root" | "marker" | undefined {
  const owner = side.marker.replace(/[0-9]+$/, "");
  const first = Number(side.marker.slice(owner.length));
  const isOwn = (value: string): boolean => {
    const number = value.slice(owner.length);
    return value.startsWith(owner) && /^[0-9]+$/.test(number) && first <= Number(number) && Number(number) <= side.last;
  };
  if (tags.some(({ attributes }) => attributes.has("data-c"))) return "root";
  const markers = tags.flatMap(({ attributes }) => [attributes.get("data-r"), attributes.get("data-t")]);
  return markers.every((marker) => marker === undefined || isOwn(marker)) ? undefined : "marker";
}

function report(ctx: RenderContext, file: string, side: Side, code: typeof ss1120.code | typeof ss1320.code, message: string, fix: string): void {
  const { diagnostics } = stateOf(ctx);
  if (diagnostics.some((d) => d.code === code && d.file === file && d.start === side.start)) return;
  diagnostics.push({ code, severity: "error", file, start: side.start, end: side.end, message, fix });
}

function write(ctx: RenderContext, file: string, side: Side, on: boolean, html: string): string {
  const found = scan(html);
  const shape = shapeOf(found);
  const part = foreignPart(found, side);
  if (shape !== undefined) report(ctx, file, side, ss1120.code, ss1120.message(side.name, shape), ss1120.fix(side.name, shape));
  if (part !== undefined) report(ctx, file, side, ss1320.code, ss1320.message(side.name, part), ss1320.fix(side.name, part));
  let text = html;
  const root = found.top[0];
  if (side.mark !== undefined && root !== undefined && shape === undefined && part === undefined) {
    if (root.attributes.has("data-r")) {
      throw new Error(`${file}: \`<${side.name}>\` is a branch and returns an element that this component already binds, and an element has one marker. Write that element as the branch itself.`);
    }
    text = html.slice(0, root.end) + side.mark.join("") + html.slice(root.end);
  }
  return on ? text : `<template data-t="${side.marker}">${text}</template>`;
}

export function $b(ctx: RenderContext, file: string, active: number, sides: readonly Side[]): Part {
  return join(
    sides.map((side, index) => {
      const on = index === active;
      const html = side.html(on);
      return html instanceof Html ? write(ctx, file, side, on, html.html) : html.then((done) => write(ctx, file, side, on, done.html));
    }),
  );
}
