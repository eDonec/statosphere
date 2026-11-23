import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { type RenderContext, stateOf } from "./context.ts";
import { escapeAttribute } from "./html.ts";

type Refused = { bad: string; found: string };
export type Serialised = { json: string } | Refused;

function nameOf(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "function") return "a function";
  if (typeof value === "symbol") return "a symbol";
  const name = (value as object).constructor?.name;
  return name === undefined || name === "" ? "an object of an unnamed class" : `a ${name}`;
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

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

function serialiseAll(ctx: RenderContext, values: readonly unknown[], file: string, offsets: readonly number[]): string | undefined {
  let ok = true;
  values.forEach((value, index) => {
    const found = walkValue(value, "", false);
    if (found === undefined) return;
    ok = false;
    const at = offsets[index] ?? 0;
    stateOf(ctx).diagnostics.push({
      code: ss2020.code,
      severity: ss2020.severity,
      file,
      start: at,
      end: at,
      message: ss2020.message(found.found, found.bad),
      fix: ss2020.fix(found.found, found.bad),
    });
  });
  return ok ? JSON.stringify(values) : undefined;
}

export function $c(
  ctx: RenderContext,
  id: string,
  file: string,
  values: readonly unknown[],
  offsets: readonly number[],
): string {
  const page = stateOf(ctx);
  const json = values.length === 0 ? undefined : serialiseAll(ctx, values, file, offsets);
  if (json === undefined) {
    page.components.set(id, page.components.get(id) ?? 0);
    return ` data-c="${escapeAttribute(id)}"`;
  }
  page.components.set(id, (page.components.get(id) ?? 0) + Buffer.byteLength(json));
  return ` data-c="${escapeAttribute(id)}" data-p="${escapeAttribute(json)}"`;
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
  return ` data-v="${escapeAttribute(text).replaceAll("\r", "&#13;")}"`;
}
