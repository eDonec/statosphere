import type { Binding, BindingTarget } from "../analyse/model.ts";
import { writesFalse } from "../html-tables.ts";

export const urlCheck = "$safeUrl";

function unsupported(target: BindingTarget, shape: Binding["shape"]): never {
  throw new Error(`No binding statement exists for a ${target.kind} binding of shape ${shape}; analyse should have refused it.`);
}

// A value that is no name of its own is computed once, for the places that read it.
function once(value: string, isName: boolean, write: (value: string) => string): string {
  return isName ? write(value) : `{ const $u = ${value}; ${write("$u")}; }`;
}

// Written again with the address it has, a frame loads and a video starts from its beginning.
const loads: ReadonlySet<string> = new Set(["src", "data", "poster"]);
export const isOrderedStyle = (target: BindingTarget): boolean => target.kind === "style" && target.form === "ordered";

export const mediaFlag = ({ media }: BindingTarget & { kind: "url" }): string => (media ? "1" : "0");

const checkedUrl = (value: string, media: string): string => `${urlCheck}(${value} === true ? "" : \`\${${value}}\`, ${media})`;

export function rowUrlLines(element: string, name: string, value: string, media: string): readonly [string, string] {
  return [
    `if ((${value} ?? false) === false) ${element}.removeAttribute(${name});`,
    `else if ((${value} = ${checkedUrl(value, media)}) !== ${element}.getAttribute(${name})) ${element}.setAttribute(${name}, ${value});`,
  ];
}

const textNode = (element: string): string => `(${element}.childNodes[1] || ${element}.querySelector("br") ? ${element} : ${element}.lastChild || ${element}).textContent`;

export const textFunction = `const $text = ($el, $value) => {
    ${textNode("$el")} = $value;
  };`;

export const guardsText = ({ target, shape }: Pick<Binding, "target" | "shape">): boolean => target.kind === "text" && (shape !== "number" || target.edited === true);

export function bindingStatement(
  target: BindingTarget,
  shape: Binding["shape"],
  html: boolean,
  element: string,
  value: string,
  isName = false,
): string {
  const absentOrSet = (remove: string, set: (value: string) => string): string => once(value, isName, (v) => `(${v} ?? false) === false ? ${remove} : ${set(v)}`);
  switch (target.kind) {
    case "part":
    case "pass":
      throw new Error("A pass and a part are written by the flush and by the fill of a row.");
    case "behaviour": {
      const json = `JSON.stringify(${value})`;
      if (element === "$root") return `$root.setAttribute("data-p-" + $root.dataset.u, ${json})`;
      return target.given ? `${element}.setAttribute("data-p" + (${element}.dataset.u ? "-" + ${element}.dataset.u : ""), ${json})` : `${element}.dataset.p = ${json}`;
    }
    case "text":
      if (shape !== "string" && shape !== "number") return unsupported(target, shape);
      return `${guardsText({ target, shape }) ? textNode(element) : `(${element}.childNodes[1] ? ${element} : ${element}.lastChild || ${element}).textContent`} = ${value}`;
    case "property":
      if (target.optional === true) return once(value, isName, (v) => `${v} == null || ${target.name === "value" && shape !== "string" ? `Object.is(+${element}.value, ${v}) || ` : ""}(${element}.${target.name} = ${v})`);
      if (target.name === "value" && shape === "number") return once(value, isName, (v) => `Object.is(+${element}.value, ${v}) || (${element}.value = ${v})`);
      return `${element}.${target.name} = ${value}`;
    case "aria":
      return shape === "general" ? `${element}.${target.property} = (${value}) ?? null` : `${element}.${target.property} = ${value}`;
    case "boolean": {
      const name = JSON.stringify(target.name);
      if (target.name.toLowerCase() === "hidden" && (shape === "string" || shape === "general")) return once(value, isName, (v) => `${v} ? ${element}.setAttribute(${name}, /^until-found$/i.test(${v}) ? "until-found" : "") : ${element}.removeAttribute(${name})`);
      return `${element}.toggleAttribute(${name}, !!(${value}))`;
    }
    case "class":
      if (target.form === "string" && shape === "general") {
        const given = (v: string): string => `${v} === true ? "" : ${v}`;
        return absentOrSet(`${element}.removeAttribute("class")`, (v) => (html ? `${element}.className = ${given(v)}` : `${element}.setAttribute("class", ${given(v)})`));
      }
      if (target.form === "string" && shape !== "string") return unsupported(target, shape);
      return html ? `${element}.className = ${value}` : `${element}.setAttribute("class", ${value})`;
    case "style": {
      if (target.form === "ordered") return `$style(${element}, ${value})`;
      if (target.form === "string") {
        if (shape === "string") return `${element}.style.cssText = ${value}`;
        return shape === "general" ? absentOrSet(`${element}.removeAttribute("style")`, (v) => `${element}.style.cssText = ${v}`) : unsupported(target, shape);
      }
      const key = JSON.stringify(target.property);
      if (shape === "string" || shape === "number") return `${element}.style.setProperty(${key}, ${value})`;
      return absentOrSet(`${element}.style.removeProperty(${key})`, (v) => `${element}.style.setProperty(${key}, ${v})`);
    }
    case "url": {
      const name = JSON.stringify(target.name);
      const media = mediaFlag(target);
      if (loads.has(target.name) && (shape === "string" || shape === "number")) return `{ const $u = ${urlCheck}(${shape === "number" ? `String(${value})` : value}, ${media}); $u === ${element}.getAttribute(${name}) || ${element}.setAttribute(${name}, $u); }`;
      if (loads.has(target.name)) return `{ let $u = ${value}; ${rowUrlLines(element, name, "$u", media).join(" ")} }`;
      if (shape === "string") return `${element}.setAttribute(${name}, ${urlCheck}(${value}, ${media}))`;
      if (shape === "number") return `${element}.setAttribute(${name}, ${urlCheck}(String(${value}), ${media}))`;
      return absentOrSet(`${element}.removeAttribute(${name})`, (v) => `${element}.setAttribute(${name}, ${checkedUrl(v, media)})`);
    }
    case "attribute": {
      const name = JSON.stringify(target.name);
      if (shape === "string" || shape === "number") return `${element}.setAttribute(${name}, ${value})`;
      if (writesFalse(target.name)) {
        return once(value, isName, (v) => `${v} == null ? ${element}.removeAttribute(${name}) : ${element}.setAttribute(${name}, ${v})`);
      }
      if (shape === "boolean") return `${element}.toggleAttribute(${name}, !!(${value}))`;
      return absentOrSet(`${element}.removeAttribute(${name})`, (v) => `${element}.setAttribute(${name}, ${v} === true ? "" : ${v})`);
    }
  }
}
