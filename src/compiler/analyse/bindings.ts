import { urlAttributes } from "../html-tables.ts";
import {
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  significant,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import type { Names } from "./captures.ts";
import { type HostElement, liveComponents, rangeOf, refuse, refuseLater, type Work } from "./index.ts";
import type { Binding } from "./model.ts";

const controls: ReadonlySet<string> = new Set(["input", "select", "textarea"]);

export function findBindings(work: Work, _names: Names): readonly Node[] {
  const nodes: Node[] = [];
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const found of syntax.bindings) {
      const { expression } = found;
      const parent = expression.parent;
      if (isJsxAttribute(parent)) {
        const opening = parent.parent.parent as JsxTagged;
        const name = jsxAttributeName(parent).toLowerCase();
        if ((name === "value" || name === "checked") && controls.has(jsxTagName(opening))) {
          refuse(work, parent, `\`${name}\` bound to state on \`<${jsxTagName(opening)}>\``, 4);
        }
        if (urlAttributes.has(name)) refuse(work, parent, `A URL attribute (\`${name}\`) bound to state`, 5);
        refuseLater(work, parent, "An attribute binding");
      }
      if (!isJsxElement(parent) || !isHostTag(parent.openingElement)) {
        refuseLater(work, expression, "A text binding that is not inside a host element");
      }
      const children = significant(parent.children);
      if (children.length !== 1) refuseLater(work, expression, "A text binding mixed with other children");
      const binding: Binding = {
        element: -1,
        target: { kind: "text" },
        expression: rangeOf(expression.expression as Node),
        shape: "general",
        mask: found.reads,
      };
      component.bindings.push(binding);
      syntax.bindingFor.set(binding, { ...found, element: parent as HostElement });
      nodes.push(expression.expression as Node);
    }
    component.bindings.sort((a, b) => a.expression.start - b.expression.start);
  }
  return nodes;
}

export function setShapes(work: Work, types: ReadonlyMap<Node, Type>): void {
  for (const component of liveComponents(work)) {
    for (const [binding, found] of component.syntax.bindingFor) {
      const node = found.expression.expression as Node;
      const type = types.get(node);
      binding.shape = type === undefined ? "general" : work.input.queries.shape(type);
      if (binding.target.kind === "text" && binding.shape !== "string" && binding.shape !== "number") {
        refuse(work, node, "A text binding whose type is not `string` or `number`", "none");
      }
    }
  }
}
