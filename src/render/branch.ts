import ss1120 from "../compiler/diagnostics/ss1120.ts";
import ss1320 from "../compiler/diagnostics/ss1320.ts";
import { type RenderContext, RenderProblem, reportOnce, stateOf } from "./context.ts";
import { $t, add, type Html, join, map, type Part, write } from "./html.ts";
import { type Scan, scan, type Tag } from "./scan.ts";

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

function foreignPart({ tags }: Scan, side: Side, standing: boolean): "root" | "marker" | undefined {
  const owner = side.marker.replace(/[0-9]+$/, "");
  const first = Number(side.marker.slice(owner.length));
  const isOwn = (value: string): boolean => {
    const number = value.slice(owner.length);
    return value.startsWith(owner) && /^[0-9]+$/.test(number) && first <= Number(number) && Number(number) <= side.last;
  };
  if (standing && tags.some(({ attributes }) => attributes.has("data-c"))) return "root";
  const isFound = ({ attributes, within }: Tag): boolean =>
    ["data-r", "data-t", "data-o"].every((name) => {
      const marker = attributes.get(name);
      return marker === undefined || isOwn(marker) || within.some(isRootOf(marker.replace(/\.?[0-9]+$/, "")));
    });
  return tags.every(isFound) ? undefined : "marker";
}

function report(ctx: RenderContext, file: string, side: Side, code: typeof ss1120.code | typeof ss1320.code, message: string, fix: string): void {
  reportOnce(ctx, { code, severity: "error", file, start: side.start, end: side.end, message, fix });
}

function writeSide(ctx: RenderContext, file: string, at: string, side: Side, on: boolean, standing: boolean, html: string): string {
  const found = scan(html);
  const shape = shapeOf(found);
  const part = foreignPart(found, side, standing);
  if (shape !== undefined) report(ctx, file, side, ss1120.code, ss1120.message(side.name, shape), ss1120.fix(side.name, shape));
  if (part !== undefined) report(ctx, file, side, ss1320.code, ss1320.message(side.name, part), ss1320.fix(side.name, part));
  if (found.tags.some(({ attributes }) => attributes.has("data-c") && (!on || attributes.has("data-l")))) stateOf(ctx).branches = true;
  let text = html;
  const root = found.top[0];
  if (side.mark !== undefined && root !== undefined && shape === undefined && part === undefined) {
    if (root.attributes.has("data-r")) {
      throw new Error(`${file}:${at}: \`<${side.name}>\` is a branch and returns an element that this component already binds, and an element has one marker. Write that element as the branch itself.`);
    }
    text = html.slice(0, root.end) + side.mark.join("") + html.slice(root.end);
  }
  if (on && !standing) return text;
  return `${on ? text : ""}<template data-t="${side.marker}">${on ? "" : text}</template>`;
}

// A first value that comes from a live prop would be missing for good, since only what is bound follows the prop.
export function $late(_ctx: RenderContext, got: boolean, file: string, start: number, end: number, name: string, prop: string): void {
  if (got) return;
  throw new RenderProblem({ code: ss1320.code, severity: "error", file, start, end, message: ss1320.message(name, "start", prop), fix: ss1320.fix(name, "start", prop) });
}

class HiddenSideError extends Error {}

function hiddenError(error: unknown, file: string, at: string, side: Side): unknown {
  if (error instanceof HiddenSideError || error instanceof RenderProblem) return error;
  const reason = error instanceof Error ? error.message : String(error);
  const found = new HiddenSideError(
    `${file}:${at}: \`<${side.name}>\` in this branch could not be rendered: ${reason.replace(/\.$/, "")}. A side is rendered by the build whether or not it is shown, so everything it reads must have a value while it is hidden too, as in \`user?.name\`.`,
    { cause: error },
  );
  const frames = error instanceof Error ? /\n {4}at [\s\S]*$/.exec(error.stack ?? "")?.[0] : undefined;
  if (frames !== undefined) found.stack = `Error: ${found.message}${frames}`;
  return found;
}

function guarded(make: () => Part, fail: (error: unknown) => never): Part {
  const attempt = <T extends Part>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      return fail(error);
    }
  };
  const part = attempt(make);
  if (typeof part === "string") return part;
  return (ctx, out) => {
    const text = attempt(() => write(part, ctx));
    add(typeof text === "string" ? text : text.catch(fail), ctx, out);
  };
}

export function $b(ctx: RenderContext, file: string, at: string, active: number, sides: readonly Side[], standing = false, bare = false): Part {
  if (bare) return $t(sides[active]?.html(true));
  return join(
    sides.map((side, index) => {
      const on = index === active;
      const fail = (error: unknown): never => {
        throw on ? error : hiddenError(error, file, at, side);
      };
      return map(guarded(() => $t(side.html(on)), fail), (html) => writeSide(ctx, file, at, side, on, standing, html));
    }),
  );
}
