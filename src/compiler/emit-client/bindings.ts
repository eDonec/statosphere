import type { Binding, BindingTarget } from "../analyse/model.ts";

export function bindingStatement(
  target: BindingTarget,
  shape: Binding["shape"],
  _html: boolean,
  element: string,
  value: string,
): string {
  if (target.kind === "text" && (shape === "string" || shape === "number")) return `${element}.textContent = ${value}`;
  throw new Error(
    `The flush statement for a ${target.kind} binding of shape ${shape} is not written yet; a later task of this milestone builds it.`,
  );
}
