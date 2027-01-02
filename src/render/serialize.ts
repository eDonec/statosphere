import ss3020 from "../compiler/diagnostics/ss3020.ts";
import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { innerCaptures, ownLoad } from "../compiler/html-tables.ts";
import { hasRoot, lendOuter, nameIn, type Outer, outerOf, ownRoot, ownWaits, type RenderContext, refuseLoad, reportOnce, settleLent, settlePlace, spareMark, stateOf, takePlace, waitsOf } from "./context.ts";
import { escapeAttribute, join, map, passing, type Part } from "./html.ts";
import { scan } from "./scan.ts";
import { byteLength, inert } from "./tokens.ts";
import { Refusal } from "./refusal.ts";

type Refused = { bad: string; found: string };
export type Serialised = { json: string } | Refused;

function nameOf(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
  if (typeof value === "bigint") return `${value}n`;
  // A function that a use writes for a prop has the name of that prop, and of a given element `textOf/render`.
  if (typeof value === "function") return value.name === "" ? "a function" : `the function \`${value.name.split("/")[0]}\``;
  if (typeof value === "symbol") return "a symbol";
  if (value === null || typeof value === "boolean") return String(value);
  const name = (value as object).constructor?.name;
  return name === undefined || name === "" ? "an object of an unnamed class" : `a ${name}`;
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

type Open = readonly [prop: string, place: string | undefined];

const given = new WeakMap<object, readonly [file: string, start: number]>();

// Notes the use that gives a value which JSON may not hold.
export function $from<Value>(value: Value, file: string, start: number): Value {
  if (typeof value === "object" && value !== null) given.set(value, [file, start]);
  return value;
}

// Where a use gives this value, if it is one that a use noted.
export const givenAt = (value: unknown): readonly [file: string, start: number] | undefined => (typeof value === "object" && value !== null ? given.get(value) : undefined);

// A value that may be `undefined`, which JSON cannot say: `[]`, or the value in an array.
class Maybe {
  readonly value: unknown;
  readonly open: Open | undefined;

  constructor(value: unknown, open?: Open) {
    this.value = value;
    this.open = open;
  }

  toJSON(): readonly unknown[] {
    return this.value === undefined ? [] : [this.value];
  }
}

export const $maybe = (value: unknown, prop?: string, place?: string): Maybe => new Maybe(value, prop === undefined ? undefined : [prop, place]);

function walkValue(value: unknown, path: string, property: boolean): Refused | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) && !Object.is(value, -0) ? undefined : { bad: path, found: nameOf(value) };
  }
  if (value === undefined) return property ? undefined : { bad: path, found: "undefined" };
  if (typeof value !== "object") return { bad: path, found: nameOf(value) };
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = walkValue(value[index], `${path}[${index}]`, false);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isPlainObject(value)) return { bad: path, found: nameOf(value) };
  for (const [key, inner] of Object.entries(value)) {
    const found = walkValue(inner, /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`, true);
    if (found !== undefined) return found;
  }
  return undefined;
}

export function serialise(value: unknown): Serialised {
  const found = walkValue(value, "", false);
  return found ?? { json: JSON.stringify(value) };
}

export function serialiseAll(ctx: RenderContext, values: readonly unknown[], file: string, offsets: readonly number[]): string | undefined {
  let ok = true;
  values.forEach((value, index) => {
    const found = value instanceof Maybe ? walkValue(value.value, "", true) : walkValue(value, "", false);
    if (found === undefined) return;
    ok = false;
    const open = value instanceof Maybe ? value.open : undefined;
    const use = value instanceof Maybe && typeof value.value === "object" && value.value !== null ? given.get(value.value) : undefined;
    const [from, at] = use ?? [file, offsets[index] ?? 0];
    stateOf(ctx).diagnostics.push({
      code: ss2020.code,
      severity: ss2020.severity,
      file: from,
      start: at,
      end: at,
      message: ss2020.message(found.found, found.bad, nameIn(ctx), open),
      fix: ss2020.fix(found.found, found.bad, nameIn(ctx), open),
    });
  });
  return ok ? JSON.stringify(values) : undefined;
}

const islandFrom = 2048;
const warnFrom = 10240;

// The captured data of one instance, from its root's attributes to the end of its root.
export interface Island {
  mode: "auto" | "always";
  // For each projection, the place in the page of the row of every item of its source.
  positions: number[][];
  write(html: string): string;
}

export function $island(mode: Island["mode"]): Island {
  return { mode, positions: [], write: (html) => html };
}

const withPlaces = (json: string, { positions }: Island): string => `${[json.slice(0, -1), ...positions.map((places) => JSON.stringify(places))].join(",")}]`;

export function $d(data: Island, ...children: readonly Part[]): Part {
  return map(join(children), (html) => data.write(html));
}

export type Fields = { readonly [name: string]: true | Fields };

function pick(value: unknown, fields: Fields): unknown {
  if (value === null || value === undefined) return value;
  return Object.fromEntries(
    Object.entries(fields).flatMap(([name, inner]): [string, unknown][] => {
      const found = (value as Record<string, unknown>)[name];
      return found === undefined || found === (Object.prototype as unknown as Record<string, unknown>)[name] ? [] : [[name, inner === true ? found : pick(found, inner)]];
    }),
  );
}

export function $pick(value: unknown, fields: Fields, each = false): unknown {
  return each && Array.isArray(value) ? value.map((item) => pick(item, fields)) : pick(value, fields);
}

function measure(ctx: RenderContext, file: string, at: number, json: string): void {
  const bytes = byteLength(json);
  if (bytes > warnFrom) reportOnce(ctx, { code: ss3020.code, severity: ss3020.severity, file, start: at, end: at, message: ss3020.message(bytes), fix: ss3020.fix(bytes) });
}

const strategies: readonly unknown[] = ["eager", "visible", "idle", "interact"];

export function $l(value: unknown, file: string, position: string): string | undefined {
  if (value === undefined) return undefined;
  if (strategies.includes(value)) return value as string;
  const media = typeof value === "object" && value !== null && "media" in value ? value.media : undefined;
  if (typeof media === "string" && media.trim() !== "") return `media:${media}`;
  const trigger = typeof value === "object" && value !== null && "interact" in value ? value.interact : undefined;
  if (typeof trigger === "string" && trigger !== "") return `interact:${trigger}`;
  const given = value !== null && typeof value === "object" ? "an object with no media query and no id" : typeof value === "string" ? JSON.stringify(value) : nameOf(value);
  throw new Refusal(
    `${file}:${position}: The value of \`load\` is ${given}, which is not a load strategy. It can be "eager", "visible", "idle", "interact", { media: "(...)" } or { interact: "id" }.`,
  );
}

export function rootAttributes(ctx: RenderContext, id: string, json: string | undefined, load: string | undefined, file: string, at: number): string {
  return writtenRoot(ctx, id, json, load, file, at, ownWaits(ctx));
}

function writtenRoot(ctx: RenderContext, id: string, json: string | undefined, load: string | undefined, file: string, at: number, waits: ReadonlySet<string>): string {
  stateOf(ctx).root(id, load, nameIn(ctx), file, waits.size > 0);
  const data = json === undefined ? "" : ` data-p="${escapeAttribute(json)}"`;
  if (json !== undefined) {
    stateOf(ctx).captured(id, json, `data-c="${escapeAttribute(id)}"${data}`);
    measure(ctx, file, at, json);
  }
  const strategy = load === undefined ? "" : ` data-l="${escapeAttribute(load)}"`;
  return ` data-c="${escapeAttribute(id)}"${data}${strategy}${waits.size === 0 ? "" : ` data-w="${[...waits].join(" ")}"`}`;
}

// What `$k` writes on the element of a component that has a `load` and nothing to start itself.
export function settled(ctx: RenderContext, html: string): string {
  if (!hasRoot(ctx, html)) {
    const { top, loose } = scan(html);
    if (top.length > 1 || (top.length === 1 && loose)) return refuseLoad(ctx);
  }
  return settlePlace(ctx, html, ({ id, load = "" }, waits) => {
    stateOf(ctx).place(id, load, nameIn(ctx));
    return ` data-c="${id}" data-l="${escapeAttribute(load)}"${waits.size === 0 ? "" : ` data-w="${[...waits].join(" ")}"`}`;
  });
}

const behaviourText = (id: string, data: string | undefined, load: string | undefined): string =>
  ` data-u="${id}"${data === undefined ? "" : ` ${innerCaptures(id)}="${data}"`}${load === undefined ? "" : ` ${ownLoad(id)}="${load}"`}`;

export function behaviourAttributes(ctx: RenderContext, id: string, json: string | undefined, load: string | undefined, file: string, at: number, onRoot: boolean | undefined): string {
  const page = stateOf(ctx);
  page.behaviours.add(id);
  const start = load === "eager" ? undefined : load;
  if (onRoot === false) {
    const given = takePlace(ctx, id, start);
    if (given !== undefined) return writtenRoot(ctx, id, json, given, file, at, ownWaits(ctx));
  }
  if (onRoot !== true) return writtenRoot(ctx, id, json, start, file, at, load === "eager" ? new Set() : waitsOf(ctx, true));
  page.shared = true;
  page.root(id, start, nameIn(ctx), file, ownWaits(ctx).size > 0);
  const written = behaviourText(id, json === undefined ? undefined : escapeAttribute(json), start === undefined ? undefined : escapeAttribute(start));
  if (json !== undefined) {
    page.captured(id, json, written);
    measure(ctx, file, at, json);
  }
  return written;
}

// Gives the names of a component's root to the component that returns the element of a behaviour.
function shareRoot(ctx: RenderContext, opening: string, id: string, attributes: ReadonlyMap<string, string>): string {
  const page = stateOf(ctx);
  page.shared = true;
  const [data, load] = [attributes.get("data-p"), attributes.get("data-l")];
  const captured = `data-c="${id}"${data === undefined ? "" : ` data-p="${data}"`}`;
  const waits = attributes.get("data-w");
  const old = ` ${captured}${load === undefined ? "" : ` data-l="${load}"`}${waits === undefined ? "" : ` data-w="${waits}"`}`;
  const written = behaviourText(id, data, load);
  const instance = page.instances.find((one) => one.component === id && one.written === captured);
  if (instance !== undefined) instance.written = written;
  const at = opening.lastIndexOf(old);
  return opening.slice(0, at) + written + opening.slice(at + old.length);
}

function innerAttributes(ctx: RenderContext, { id: outermost, inner, lent, hands }: Outer, id: string, json: string | undefined, file: string, at: number, isLink = false, isSpare = false): string {
  inner.push(id);
  if (lent !== undefined && (isLink || (isSpare && hands !== true)) && json === undefined) {
    lent.links.push(id);
    return "";
  }
  if (lent !== undefined) {
    lent.isUsed = true;
    lent.isMoving = true;
  }
  stateOf(ctx).holds(outermost, id);
  stateOf(ctx).shares(id);
  return json === undefined ? "" : captured(ctx, innerCaptures(id), id, json, file, at);
}

function captured(ctx: RenderContext, attribute: string, id: string, json: string, file: string, at: number): string {
  const written = ` ${attribute}="${escapeAttribute(json)}"`;
  stateOf(ctx).captured(id, json, written);
  measure(ctx, file, at, json);
  return written;
}

export function $q(ctx: RenderContext, id: string, file: string, values: readonly unknown[], offsets: readonly number[], load?: string, provides = "", own = "", data?: Island, gives?: boolean | "link", hands = false): Outer {
  const lent = gives === undefined || gives === "link" ? undefined : lendOuter(ctx, id, load, own === "" ? undefined : own, gives);
  const serialised = (): string | undefined => (values.length === 0 ? undefined : serialiseAll(ctx, values, file, offsets));
  const json = lent === undefined ? serialised() : undefined;
  const at = offsets[0] ?? 0;
  const outer = outerOf(ctx);
  const component = nameIn(ctx);
  const inner = outer?.inner ?? [];
  const ready = data === undefined ? json : undefined;
  if (component !== undefined) stateOf(ctx).named.set(id, component);
  if (outer === undefined && lent === undefined) ownRoot(ctx, id, load);
  const innermost = outer === undefined ? undefined : innerAttributes(ctx, outer, id, ready, file, at, gives === "link");
  return {
    id: outer?.id ?? id,
    inner,
    hands: hands || outer?.hands === true,
    lent: outer === undefined ? lent : outer.lent,
    place(given, name) {
      const html = lent === undefined ? given : settleLent(ctx, given);
      const { top, loose, closed } = scan(html);
      const [tag] = top;
      const fail = (reason: string): never => {
        throw new Refusal(`${file}: \`${component}\` is a live component and returns \`<${name}>\`, ${reason}`);
      };
      const isOne = tag !== undefined && top.length === 1 && !loose && closed;
      if (!isOne && load !== undefined) return refuseLoad(ctx);
      if (!isOne) return fail("which gives something other than one HTML element. The element is where the instance lives, and what takes a handler or state that a use passes: write one around it, or pass neither in this use.");
      const held = tag.attributes.get("data-c");
      if (held !== undefined && !stateOf(ctx).behaviours.has(held)) return fail("whose element is already the root of another live component. An element is the root of one instance, so write one around it.");
      if ([...inner, outer?.id ?? id].some((own) => ["data-r", "data-t"].some((attribute) => tag.attributes.get(attribute)?.replace(/\.?[0-9]+$/, "") === own))) {
        return fail("which gives back an element that a component on it already binds. The element a component binds stands inside its root, so return that element itself, or write one around it.");
      }
      const twice = outer === undefined ? [id, ...inner].find((one, index, all) => all.indexOf(one) !== index && [`data-p-${one}=`, `data-r="${one}`, `data-t="${one}`].some((own) => html.includes(` ${own}`))) : undefined;
      if (twice !== undefined) {
        const { named } = stateOf(ctx);
        const count = [id, ...inner].filter((one) => named.get(one) === named.get(twice)).length;
        throw new Refusal(`${file}: \`${named.get(twice)}\` stands on one element ${count === 2 ? "twice" : `${count} times`}, and has first values or elements of its own there. The script finds what a component holds on an element by its name. Write an element around one of them, or leave one out.`);
      }
      if (provides !== "" && tag.attributes.has("data-x")) return fail("and both provide a live context. An element holds the contexts of one component, so write one around it.");
      if (lent?.isUsed === false) return `${html.slice(0, tag.end).trimEnd()}${own === "" ? "" : (spareMark(ctx, own) ?? own)}${html.slice(tag.end)}`;
      for (const link of lent?.links ?? []) {
        stateOf(ctx).holds(id, link);
        stateOf(ctx).shares(link);
      }
      const shared = outer === undefined && inner.length > 0 ? ` data-b="${inner.join(" ")}"` : "";
      const opening = html.slice(0, tag.end).trimEnd();
      // What the component on this root reads is known by now, and with it what the root waits for.
      const attributes = innermost ?? rootAttributes(ctx, id, lent === undefined ? ready : serialised(), load, file, at);
      const late = data === undefined || json === undefined ? "" : captured(ctx, outer === undefined ? "data-p" : innerCaptures(id), id, withPlaces(json, data), file, at);
      return `${held === undefined ? opening : shareRoot(ctx, opening, held, tag.attributes)}${attributes}${late}${shared}${provides === "" ? "" : ` data-x="${provides}"`}${own === passing ? " " : own}${html.slice(tag.end)}`;
    },
  };
}

export function $c(
  ctx: RenderContext,
  id: string,
  file: string,
  values: readonly unknown[],
  offsets: readonly number[],
  load?: string,
  data?: Island,
  isSpare = false,
): string {
  const json = values.length === 0 ? undefined : serialiseAll(ctx, values, file, offsets);
  const at = offsets[0] ?? 0;
  const outer = outerOf(ctx);
  const component = nameIn(ctx);
  if (component !== undefined) stateOf(ctx).named.set(id, component);
  if (outer === undefined) ownRoot(ctx, id, load);
  const write = (written: string | undefined): string => (outer === undefined ? rootAttributes(ctx, id, written, load, file, at) : innerAttributes(ctx, outer, id, written, file, at, false, isSpare));
  if (data === undefined || json === undefined || (data.mode === "auto" && byteLength(json) <= islandFrom)) {
    return write(json);
  }
  measure(ctx, file, at, json);
  data.write = (html) => {
    const text = withPlaces(json, data);
    const written = `<script type="application/json" data-d>${inert(text.replaceAll("<", "\\u003c"), "\\ue000")}</script>`;
    stateOf(ctx).captured(id, text, written);
    return html + written;
  };
  return write(undefined);
}

export function $v(
  ctx: RenderContext,
  form: "s" | "n" | "j",
  file: string,
  values: readonly unknown[],
  offsets: readonly number[],
): string {
  const json = serialiseAll(ctx, values, file, offsets);
  if (json === undefined) return "";
  const text = form === "j" ? json : String(values[0]);
  stateOf(ctx).captures.push(text);
  return ` data-v="${escapeAttribute(text).replaceAll("\r", "&#13;")}"`;
}
