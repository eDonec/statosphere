import { type RenderContext, stateOf } from "./context.ts";
import { escapeAttribute } from "./html.ts";

export type Serialised = { json: string } | { bad: string; found: string };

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

function walkValue(value: unknown, path: string, property: boolean): Serialised | undefined {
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

function serialiseAll(values: readonly unknown[], file: string, offsets: readonly number[]): string {
  values.forEach((value, index) => {
    const found = serialise(value);
    if ("bad" in found) {
      throw new Error(
        `${file}, offset ${offsets[index]}: the captured value is not JSON: found ${found.found} at \`${found.bad || "the value itself"}\`. SS2020 reports this from a later task of this milestone.`,
      );
    }
  });
  return JSON.stringify(values);
}

export function $c(
  ctx: RenderContext,
  id: string,
  file: string,
  values: readonly unknown[],
  offsets: readonly number[],
): string {
  const page = stateOf(ctx);
  if (values.length === 0) {
    page.components.set(id, page.components.get(id) ?? 0);
    return ` data-c="${escapeAttribute(id)}"`;
  }
  const json = serialiseAll(values, file, offsets);
  page.components.set(id, (page.components.get(id) ?? 0) + Buffer.byteLength(json));
  return ` data-c="${escapeAttribute(id)}" data-p="${escapeAttribute(json)}"`;
}

export function $v(
  _ctx: RenderContext,
  form: "s" | "n" | "j",
  file: string,
  values: readonly unknown[],
  offsets: readonly number[],
): string {
  const json = serialiseAll(values, file, offsets);
  const text = form === "j" ? json : String(values[0]);
  return ` data-v="${escapeAttribute(text)}"`;
}
