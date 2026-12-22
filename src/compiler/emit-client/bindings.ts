import type { Binding, BindingTarget } from "../analyse/model.ts";

function unsupported(target: BindingTarget, shape: Binding["shape"]): never {
  throw new Error(`No binding statement exists for a ${target.kind} binding of shape ${shape}; analyse should have refused it.`);
}

function absentOrSet(test: string, remove: string, set: string): string {
  return `(${test}) == null || (${test}) === false ? ${remove} : ${set}`;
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
      // `1.` in the control is 1 in the state, and `-` is NaN: writing that would undo what is being typed.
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
