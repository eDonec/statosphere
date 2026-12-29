import { branchForm, type SideElement, type Test } from "../analyse/branches.ts";
import { holdsAwait } from "../analyse/captures.ts";
import type { Conditional } from "../analyse/model.ts";
import { writeIndex } from "../splice.ts";
import { isJsxElement, jsxTagName, type Node } from "../ts/nodes.ts";
import { emitJsx, guardOf, literal, positionOf, type ServerEmit, type SideState, writePieces } from "./jsx.ts";

function writeActive(e: ServerEmit, expression: Node, conditional: Conditional, test: Test): void {
  if (e.side === "off" || conditional.constant === -1) {
    e.out.insert("-1");
    return;
  }
  // A constant needs no prop, and the script starts from it too.
  const guard = conditional.constant === undefined ? guardOf(e, expression) : e.side === "either" ? "$on" : undefined;
  if (guard !== undefined) e.out.insert(`${guard} ? `);
  writeIndex(e.out, conditional.constant ?? test, e.emitNode);
  if (guard !== undefined) e.out.insert(" : -1");
}

function stateOfSide(outer: SideState, conditional: Conditional, index: number): SideState {
  if (outer === "off") return "off";
  if (conditional.constant === undefined) return "either";
  return conditional.constant === index ? outer : "off";
}

function writeSide(e: ServerEmit, side: SideElement, marker: number, component: string | undefined): void {
  const live = e.live as NonNullable<ServerEmit["live"]>;
  const name = jsxTagName(isJsxElement(side) ? side.openingElement : side);
  e.out.insert(`{ marker: ${literal(live.markerOf(marker, side))}, last: ${live.last(side)}, name: ${literal(name)}, start: ${side.getStart()}, end: ${side.end}, `);
  const mark = component === undefined ? undefined : live.mark(marker, side);
  if (mark !== undefined) {
    e.out.insert("mark: [");
    writePieces(e, mark);
    e.out.insert("], ");
  }
  e.out.insert(`html: ${holdsAwait(side) ? "async " : ""}(${e.side === "either" ? "$on" : ""}) => `);
  emitJsx(e, side);
  e.out.insert(" }");
}

export function writeBranch(e: ServerEmit, expression: Node, conditional: Conditional): void {
  const form = branchForm(expression);
  if (form === undefined) throw new Error("Analyse recorded a branch where the expression has no form of one.");
  e.helpers.add("$b");
  e.out.insert(`$b($ctx, $file, ${positionOf(expression)}, `);
  writeActive(e, expression, conditional, form.test);
  e.out.insert(", [");
  const outer = e.side;
  form.sides.forEach((side, index) => {
    if (index > 0) e.out.insert(", ");
    e.side = stateOfSide(outer, conditional, index);
    const { marker, component } = conditional.sides[index] as Conditional["sides"][number];
    writeSide(e, side, marker, component);
    e.side = outer;
  });
  const bare = e.live?.passive(expression) === true ? "$own === undefined" : "false";
  const holds = e.live?.holds(expression) === true;
  e.out.insert(e.live?.isInRow(conditional) === true ? `], true${bare === "false" ? "" : `, ${bare}`})` : holds ? `], false, ${bare}, true)` : bare === "false" ? "])" : `], false, ${bare})`);
}

// The body of a `.map()` callback is a value of its own, not a part of the markup around it.
export function writeRowBranch(e: ServerEmit, expression: Node, conditional: Conditional): void {
  e.helpers.add("$h");
  e.out.insert("$h(");
  writeBranch(e, expression, conditional);
  e.out.insert(")");
}
