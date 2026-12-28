import { type BindingElement, identifiersIn, isBindingElement, isMapCallback, isPropertyAccessExpression, isVariableDeclaration, type JsxTagged, type Node, type VariableDeclaration, walk } from "../ts/nodes.ts";
import type { NameInfo, Names } from "./captures.ts";
import { type ComponentWork, contains, hasErrors, liveComponents, type Work } from "./index.ts";

type Declaration = Node & Pick<VariableDeclaration | BindingElement, "name">;

const isFailed = (info: NameInfo | undefined): boolean => info?.own?.kind === "failed";

export const failName = (info: NameInfo): NameInfo => ({ ...info, class: "own", own: { kind: "failed" } });

// The names of a declaration that has an error say nothing any more, so no later stage reports a use of them.
export function failNames(components: readonly ComponentWork[], declaration: Declaration, names?: Map<Node, NameInfo>): void {
  const starts = new Set([declaration.getStart()]);
  if (declaration.name !== undefined) {
    walk(declaration.name, (node) => {
      if (isBindingElement(node)) starts.add(node.getStart());
      return undefined;
    });
  }
  for (const { fn, syntax } of components) {
    if (contains(fn, declaration)) for (const start of starts) syntax.own.set(start, { kind: "failed" });
    if (contains(fn, declaration) && isVariableDeclaration(declaration)) syntax.failed.add(declaration);
  }
  for (const [node, info] of names ?? []) if (starts.has(info.declaration?.start ?? -1)) names?.set(node, failName(info));
}

// What a name with an error is read for: the initialiser of a declaration, or the list of a `.map()` for the parameters of its callback.
function sources(component: ComponentWork): { declaration: Declaration; from: Node; failed: boolean }[] {
  const found: { declaration: Declaration; from: Node; failed: boolean }[] = [];
  walk(component.fn, (node) => {
    if (isVariableDeclaration(node) && node.initializer !== undefined && !component.syntax.own.has(node.getStart())) found.push({ declaration: node, from: node.initializer, failed: false });
    if (isMapCallback(node)) {
      const from = (node.parent as Node & { expression: Node }).expression;
      for (const parameter of node.parameters) if (parameter.name !== undefined) found.push({ declaration: parameter, from, failed: failedIn(component, node) });
    }
    return undefined;
  });
  return found;
}

export function spreadFailure(work: Work, names: Map<Node, NameInfo>): void {
  if (!hasErrors(work)) return;
  for (const component of liveComponents(work)) {
    let left = sources(component);
    for (let changed = true; changed; ) {
      const failing = left.filter(({ from, failed }) => failed || identifiersIn(from).some((id) => isFailed(names.get(id))));
      for (const { declaration } of failing) failNames([component], declaration, names);
      left = left.filter((entry) => !failing.includes(entry));
      changed = failing.length > 0;
    }
  }
}

// A tag whose component is not known because its declaration, or the tag itself, already has an error.
export function isFailedTag(work: Work, opening: JsxTagged): boolean {
  let base: Node = opening.tagName;
  while (isPropertyAccessExpression(base)) base = base.expression;
  return work.failed.tags.has(opening.getStart()) || work.failed.names.has(base.getText());
}

// Whether an expression reads a name with an error, which is reported where the name is declared.
export const readsFailed = (names: Names, node: Node): boolean => identifiersIn(node).some((id) => isFailed(names.get(id)));

export const isInFailedCall = (work: Work, node: Node): boolean => work.failed.calls.some((call) => contains(call, node));

export function failedIn(component: ComponentWork, node: Node): boolean {
  if (component.syntax.failed.size === 0) return false;
  for (let current: Node = node; current !== component.fn; current = current.parent) if (component.syntax.failed.has(current)) return true;
  return false;
}
