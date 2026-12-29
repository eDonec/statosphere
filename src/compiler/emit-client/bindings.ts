import type { Binding, BindingTarget, TextPlace } from "../analyse/model.ts";
import { writesFalse } from "../html-tables.ts";

export const urlCheck = "$safeUrl";

function unsupported(target: BindingTarget, shape: Binding["shape"]): never {
  throw new Error(`No binding statement exists for a ${target.kind} binding of shape ${shape}; analyse should have refused it.`);
}

function absentOrSet(test: string, remove: string, set: string): string {
  return `(${test}) == null || (${test}) === false ? ${remove} : ${set}`;
}

export const mediaFlag = ({ media }: BindingTarget & { kind: "url" }): string => (media ? "1" : "0");

const checkedUrl = (value: string, media: string): string => `${urlCheck}(${value} === true ? "" : \`\${${value}}\`, ${media})`;

export function rowUrlLines(element: string, name: string, value: string, media: string): readonly [string, string] {
  return [
    `if ((${value} ?? false) === false) ${element}.removeAttribute(${name});`,
    `else if ((${value} = ${checkedUrl(value, media)}) !== ${element}.getAttribute(${name})) ${element}.setAttribute(${name}, ${value});`,
  ];
}

const textNode = (element: string): string => `(${element}.childNodes[1] || !${element}.textContent ? ${element} : ${element}.lastChild).textContent`;

const nodeAt = { first: "firstChild", last: "lastChild", after: "nextSibling", before: "previousSibling" } as const;
const putAt = { first: "prepend", last: "append", after: "after", before: "before" } as const;

// An empty text has no node in the HTML, and a translator puts a `<font>` where a text was.
function placedText(element: string, place: TextPlace, isNumber: boolean): string {
  const node = `${element}.${nodeAt[place]}`;
  return isNumber ? `${node}.textContent` : `(/#|FONT/.test(${node}?.nodeName) || ${element}.${putAt[place]}(""), ${node}).textContent`;
}

export const placeFunction = `const $put = ($el, $node, $how) => (/#|FONT/.test($el[$node]?.nodeName) || $el[$how](""), $el[$node]);`;

export const makesText = ({ target, shape }: Pick<Binding, "target" | "shape">): boolean => target.kind === "text" && target.place !== undefined && shape !== "number";

export const putStatement = (element: string, place: TextPlace, value: string): string => `$put(${element}, "${nodeAt[place]}", "${putAt[place]}").textContent = ${value}`;

export const textFunction = `const $text = ($el, $value) => {
    ${textNode("$el")} = $value;
  };`;

export const guardsText = ({ target, shape }: Pick<Binding, "target" | "shape">): boolean => target.kind === "text" && target.place === undefined && (shape !== "number" || target.edited === true);

export function bindingStatement(
  target: BindingTarget,
  shape: Binding["shape"],
  html: boolean,
  element: string,
  value: string,
): string {
  switch (target.kind) {
    case "part":
    case "pass":
      throw new Error("A pass and a part are written by the flush and by the fill of a row.");
    case "text":
      if (target.place !== undefined) return `${placedText(element, target.place, shape === "number")} = ${value}`;
      if (shape !== "string" && shape !== "number") return unsupported(target, shape);
      return `${guardsText({ target, shape }) ? textNode(element) : `(${element}.lastChild || ${element}).textContent`} = ${value}`;
    case "property":
      if (target.optional === true) return `${value} == null || ${target.name === "value" && shape !== "string" ? `Object.is(+${element}.value, ${value}) || ` : ""}(${element}.${target.name} = ${value})`;
      if (target.name === "value" && shape === "number") return `Object.is(+${element}.value, ${value}) || (${element}.value = ${value})`;
      return `${element}.${target.name} = ${value}`;
    case "aria":
      return shape === "general" ? `${element}.${target.property} = (${value}) ?? null` : `${element}.${target.property} = ${value}`;
    case "boolean": {
      const name = JSON.stringify(target.name);
      return shape === "boolean" ? `${element}.toggleAttribute(${name}, ${value})` : `${element}.toggleAttribute(${name}, !!(${value}))`;
    }
    case "class":
      if (target.form === "string" && shape === "general") {
        const given = `(${value}) === true ? "" : ${value}`;
        return absentOrSet(value, `${element}.removeAttribute("class")`, html ? `${element}.className = ${given}` : `${element}.setAttribute("class", ${given})`);
      }
      if (target.form === "string" && shape !== "string") return unsupported(target, shape);
      return html ? `${element}.className = ${value}` : `${element}.setAttribute("class", ${value})`;
    case "style": {
      if (target.form === "string") {
        if (shape === "string") return `${element}.style.cssText = ${value}`;
        return shape === "general" ? absentOrSet(value, `${element}.removeAttribute("style")`, `${element}.style.cssText = ${value}`) : unsupported(target, shape);
      }
      const key = JSON.stringify(target.property);
      if (shape === "string" || shape === "number") return `${element}.style.setProperty(${key}, ${value})`;
      return absentOrSet(value, `${element}.style.removeProperty(${key})`, `${element}.style.setProperty(${key}, ${value})`);
    }
    case "url": {
      const name = JSON.stringify(target.name);
      const media = mediaFlag(target);
      if (shape === "string") return `${element}.setAttribute(${name}, ${urlCheck}(${value}, ${media}))`;
      if (shape === "number") return `${element}.setAttribute(${name}, ${urlCheck}(String(${value}), ${media}))`;
      return `{ const $u = ${value}; ($u ?? false) === false ? ${element}.removeAttribute(${name}) : ${element}.setAttribute(${name}, ${checkedUrl("$u", media)}); }`;
    }
    case "attribute": {
      const name = JSON.stringify(target.name);
      if (shape === "string" || shape === "number") return `${element}.setAttribute(${name}, ${value})`;
      if (writesFalse(target.name)) {
        return `(${value}) == null ? ${element}.removeAttribute(${name}) : ${element}.setAttribute(${name}, ${value})`;
      }
      if (shape === "boolean") return `${element}.toggleAttribute(${name}, ${value})`;
      return absentOrSet(value, `${element}.removeAttribute(${name})`, `${element}.setAttribute(${name}, (${value}) === true ? "" : ${value})`);
    }
  }
}
