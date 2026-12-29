import {
  type Child,
  isBinaryExpression,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxSelfClosingElement,
  type JsxElement,
  type Node,
  significant,
  SyntaxKind,
  unwrapAll,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import { branchForm, isNothing } from "./branches.ts";
import { type BindingSyntax, type ComponentWork, type HostElement, retryOnce, rootedComponents, type Work } from "./index.ts";
import { factOf } from "./load.ts";
import type { TextPlace } from "./model.ts";
import { elementOfComponent } from "./parts.ts";
import { hostNames, isHostElement, nodesTypesStepMayAsk } from "./tags.ts";

// What stands beside a text: an element, an element or nothing, or anything else. `anchor` is an element the script can find.
interface Beside {
  stands: "element" | "maybe" | "other";
  anchor?: HostElement;
}

export interface PlacedText {
  element: HostElement;
  place: TextPlace;
}

// The parser moves a text out of these.
const noText: ReadonlySet<string> = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup"]);

const childrenOf = (parent: JsxElement): readonly Child[] => {
  const flatten = (children: readonly Child[]): readonly Child[] => children.flatMap((child) => (isJsxFragment(child.node) ? flatten(significant(child.node.children)) : [child]));
  return flatten(significant(parent.children));
};

const isBranch = (component: ComponentWork, node: Node): boolean => component.syntax.bindings.some(({ expression, branch }) => expression === node && branch !== undefined);

function guardsOf(component: ComponentWork, { node }: Child): readonly Node[] {
  if (!isJsxExpression(node) || node.expression === undefined || isBranch(component, node)) return [];
  return (branchForm(node.expression)?.conditions ?? []).filter(({ parent }) => isBinaryExpression(parent) && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken);
}

// The conditions of `a && <b />` beside a text whose value would be written as a text of its own, such as `0`.
export function writtenGuards(work: Work): ReadonlySet<Node> {
  const guards = rootedComponents(work).flatMap((component) =>
    component.syntax.bindings.flatMap(({ expression }) => {
      const { parent } = expression;
      return isJsxElement(parent) && isHostElement(work.tags, parent.openingElement) ? childrenOf(parent).flatMap((child) => guardsOf(component, child)) : [];
    }),
  );
  const nodes = [...new Set(guards)];
  const written = new Set<Node>();
  if (nodes.length === 0) return written;
  retryOnce(work, () => {
    const { session, queries } = work.input;
    if (work.fetched?.generation !== session.generation() || !nodes.every((node) => work.fetched?.types.has(node))) {
      const all = [...new Set([...nodes, ...nodesTypesStepMayAsk(work)])];
      const answers = session.types(all);
      work.fetched = { generation: session.generation(), types: new Map(all.map((node, index) => [node, answers[index] as Type])) };
    }
    const typeOf = (node: Node): Type => work.fetched?.types.get(node) as Type;
    queries.prime(nodes.map(typeOf));
    for (const node of nodes) if (queries.written(typeOf(node))) written.add(node);
  });
  return written;
}

function isOneElement(work: Work, node: Node): boolean {
  const found = unwrapAll(node);
  if (!isJsxElement(found) && !isJsxSelfClosingElement(found)) return false;
  const opening = isJsxElement(found) ? found.openingElement : found;
  return isHostElement(work.tags, opening) || elementOfComponent(work, factOf(work, opening)) !== undefined;
}

function besideOf(work: Work, component: ComponentWork, child: Child, written: ReadonlySet<Node>): Beside | undefined {
  const { node, text } = child;
  if (text !== undefined) return { stands: "other" };
  const isElement = isJsxElement(node) || isJsxSelfClosingElement(node);
  const inner = isJsxExpression(node) ? unwrapAll(node.expression as Node) : node;
  if (isNothing(inner)) return undefined;
  if (isOneElement(work, inner)) return { stands: "element", ...(isElement && isHostElement(work.tags, isJsxElement(node) ? node.openingElement : node) && { anchor: node }) };
  const form = isJsxExpression(node) ? branchForm(inner) : undefined;
  const isElements = form?.sides.every((side) => isOneElement(work, side)) === true && !guardsOf(component, child).some((guard) => written.has(guard));
  return { stands: isElements ? "maybe" : "other" };
}

// Where the script finds a text that touches elements alone, or nothing when the text needs an element of its own.
export function placeOfText(work: Work, component: ComponentWork, { expression, inRow }: BindingSyntax, parent: JsxElement, guards: ReadonlySet<Node>): PlacedText | undefined {
  if (hostNames(work.tags, parent.openingElement)?.some((name) => noText.has(name)) !== false) return undefined;
  // In a client row every condition is a branch, which writes an element or nothing.
  const written = inRow === undefined ? guards : new Set<Node>();
  const children = childrenOf(parent);
  const at = children.findIndex(({ node }) => node === expression);
  const beside = (found: readonly Child[]): readonly Beside[] => found.flatMap((child) => besideOf(work, component, child, written) ?? []);
  const before = beside(children.slice(0, at)).at(-1);
  const [after] = beside(children.slice(at + 1));
  if (before?.stands === "other" || after?.stands === "other") return undefined;
  if (before === undefined) return { element: parent, place: "first" };
  // The build may put the data of the component at the end of its root.
  if (after === undefined && parent !== component.syntax.rootElement) return { element: parent, place: "last" };
  if (before.anchor !== undefined) return { element: before.anchor, place: "after" };
  return after?.anchor === undefined ? undefined : { element: after.anchor, place: "before" };
}
