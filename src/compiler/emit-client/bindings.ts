import type { Binding, BindingTarget } from "../analyse/model.ts";

export const urlCheck = "$safeUrl";

function unsupported(target: BindingTarget, shape: Binding["shape"]): never {
  throw new Error(`No binding statement exists for a ${target.kind} binding of shape ${shape}; analyse should have refused it.`);
}

function absentOrSet(test: string, remove: string, set: string): string {
  return `(${test}) == null || (${test}) === false ? ${remove} : ${set}`;
}

// In a row the value comes from data, so it takes every form, and it is written only when it changes.
export function rowUrlStatements(target: BindingTarget & { kind: "url" }, element: string, at: number): readonly string[] {
  const name = JSON.stringify(target.name);
  const [value, url] = [`$u${at}`, `$v${at}`];
  return [
    `const ${url} = ${value} == null || ${value} === false ? null : ${urlCheck}(${value} === true ? "" : String(${value}), ${target.media ? 1 : 0})`,
    `if (${url} !== ${element}.getAttribute(${name})) ${url} === null ? ${element}.removeAttribute(${name}) : ${element}.setAttribute(${name}, ${url})`,
  ];
}

export function bindingStatement(
  target: BindingTarget,
  shape: Binding["shape"],
  html: boolean,
  element: string,
  value: string,
): string {
  switch (target.kind) {
    case "text":
      if (shape === "string" || shape === "number") return `${element}.textContent = ${value}`;
      return unsupported(target, shape);
    case "property":
      if (target.name === "value" && shape === "number") return `Object.is(+${element}.value, ${value}) || (${element}.value = ${value})`;
      return `${element}.${target.name} = ${value}`;
    case "aria":
      return shape === "general" ? `${element}.${target.property} = (${value}) ?? null` : `${element}.${target.property} = ${value}`;
    case "boolean": {
      const name = JSON.stringify(target.name);
      return shape === "boolean" ? `${element}.toggleAttribute(${name}, ${value})` : `${element}.toggleAttribute(${name}, !!(${value}))`;
    }
    case "class":
      if (target.form === "string" && shape !== "string") return unsupported(target, shape);
      return html ? `${element}.className = ${value}` : `${element}.setAttribute("class", ${value})`;
    case "style": {
      if (target.form === "string") {
        return shape === "string" ? `${element}.style.cssText = ${value}` : unsupported(target, shape);
      }
      const key = JSON.stringify(target.property);
      if (shape === "string" || shape === "number") return `${element}.style.setProperty(${key}, ${value})`;
      return absentOrSet(value, `${element}.style.removeProperty(${key})`, `${element}.style.setProperty(${key}, ${value})`);
    }
    case "url": {
      const name = JSON.stringify(target.name);
      const set = (url: string): string => `${element}.setAttribute(${name}, ${urlCheck}(${url}, ${target.media ? 1 : 0}))`;
      if (shape === "string") return set(value);
      if (shape === "number") return set(`String(${value})`);
      return absentOrSet(value, `${element}.removeAttribute(${name})`, set(`(${value}) === true ? "" : String(${value})`));
    }
    case "attribute": {
      const name = JSON.stringify(target.name);
      if (shape === "string" || shape === "number") return `${element}.setAttribute(${name}, ${value})`;
      if (target.name.startsWith("aria-")) {
        return `(${value}) == null ? ${element}.removeAttribute(${name}) : ${element}.setAttribute(${name}, ${value})`;
      }
      if (shape === "boolean") return `${element}.toggleAttribute(${name}, ${value})`;
      return absentOrSet(value, `${element}.removeAttribute(${name})`, `${element}.setAttribute(${name}, (${value}) === true ? "" : ${value})`);
    }
  }
}
