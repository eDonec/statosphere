import { sideOf } from "./branches.ts";
import { isComputedConstant } from "./classify.ts";
import { type ComponentWork, liveComponents, type Work } from "./index.ts";
import { hasInstances, listsIn, metLists } from "./rows.ts";
import type { Binding, ComponentModel, ConditionalBlock, FlushBlock } from "./model.ts";
import { ownBitOf, writesUnarrived } from "./unarrived.ts";

// The events Chromium fires in the middle of moving an element that has focus.
const removalEvents: ReadonlySet<string> = new Set(["blur", "change", "focusout"]);

// Whether some parent passes it state. One that only holds values which no use changes gets no push.
export const isPushed = ({ receives }: Pick<ComponentModel, "receives">): boolean => receives.some(({ state, kept }) => state !== undefined && kept !== true);

function movesRunHandlers(component: ComponentWork): boolean {
  if (component.conditionals.length === 0 && component.projections.length === 0 && component.lists.length === 0) return false;
  return (
    component.handlers.some((handler) => removalEvents.has(handler.event)) ||
    component.runs.length > 0 ||
    (component.lists.length > 0 && (component.channels.length > 0 || isPushed(component))) ||
    component.lists.some(({ parts }) => parts.some(({ started }) => started)) ||
    component.clientFunctions.some((fn) => fn.wrapper !== undefined && fn.values.length > 0)
  );
}

// A control is written after the other bindings of its element and of what it holds: they can limit or remove its value.
export function placeInFlush(component: Pick<ComponentWork, "syntax">, binding: Binding): number {
  const found = component.syntax.bindingFor.get(binding);
  return found?.control === true ? found.element.end : binding.expression.start;
}

type Planned = Pick<ComponentWork, "bindings" | "conditionals" | "elements" | "projections" | "lists" | "syntax">;

function blocksOf(component: Planned, scope: number | undefined, masked: boolean): FlushBlock[] {
  const items = [
    ...component.bindings.map((binding, index) => ({ at: placeInFlush(component, binding), side: sideOf(component, binding.element), binding, index })),
    ...component.conditionals.map((conditional, index) => ({ at: conditional.site.start, side: conditional.scope, conditional, index })),
    ...component.projections.map((projection, index) => ({ at: projection.site.start, side: projection.scope, projection, index })),
    ...component.lists.map((list, index) => ({ at: list.site.start, side: list.scope, list, index })),
  ];
  const blocks: FlushBlock[] = [];
  for (const item of items.filter(({ side }) => side === scope).sort((a, b) => a.at - b.at)) {
    if ("conditional" in item) {
      blocks.push(conditionalBlock(component, item.index, masked));
      continue;
    }
    if ("projection" in item) {
      blocks.push({ mask: masked ? item.projection.mask : undefined, projection: item.index });
      continue;
    }
    if ("list" in item) {
      blocks.push({ mask: masked ? item.list.mask : undefined, list: item.index });
      continue;
    }
    const mask = masked ? item.binding.mask : undefined;
    const last = blocks.at(-1);
    if (last !== undefined && "bindings" in last && last.mask === mask) (last.bindings as number[]).push(item.index);
    else blocks.push({ mask, bindings: [item.index] });
  }
  return blocks;
}

function masksIn(blocks: readonly FlushBlock[]): (number | undefined)[] {
  return blocks.flatMap((block) => ("sides" in block ? [block.mask, ...block.sides.flatMap(masksIn)] : [block.mask]));
}

function conditionalBlock(component: Planned, index: number, masked: boolean): ConditionalBlock {
  const conditional = component.conditionals[index] as ComponentWork["conditionals"][number];
  const sidesWith = (inner: boolean): FlushBlock[][] => conditional.sides.map(({ marker }) => blocksOf(component, marker, inner));
  const sides = sidesWith(masked);
  const same = sides.flatMap(masksIn).every((mask) => mask === conditional.mask);
  return { mask: masked ? conditional.mask : undefined, conditional: index, sides: same ? sidesWith(false) : sides };
}

function setFirst(component: ComponentWork): void {
  const met = metLists(component);
  const filled = component.lists.filter((list) => hasInstances(list) || met.includes(list));
  if (!writesUnarrived(component, filled.reduce((all, { mask }) => all | mask, 0), filled)) return;
  component.first = ownBitOf(component);
  for (const list of filled) {
    list.mask |= component.first;
    list.given |= component.first;
  }
}

function readMask(component: ComponentWork): number {
  const { bindings, conditionals, projections, lists, effects, derived, channels, states, resources } = component;
  const rows = listsIn(component).flatMap((list) => [list, ...list.bindings, ...list.conditionals]);
  const shared = states.reduce((all, { origin, bit }) => (origin === undefined ? all : all | (1 << bit)), 0);
  const loaded = resources.reduce((all, { bit }) => all | (7 << bit), 0);
  return [...bindings, ...conditionals, ...projections, ...lists, ...rows, ...effects, ...derived, ...channels.flatMap(({ fields }) => fields)].reduce((all, { mask }) => all | mask, shared | loaded);
}

// A state that only the code of handlers reads starts no pass.
function dropUnread(component: ComponentWork): void {
  const read = readMask(component);
  for (const handler of component.handlers) handler.assignsMask &= read;
  for (const assignment of component.assignments) assignment.mask &= read;
  component.runs = component.runs.filter(({ assigns }) => (assigns & read) !== 0);
  for (const entry of [...component.effects, ...component.clients]) entry.flushes &&= (entry.assigns & read) !== 0;
  for (const fn of component.clientFunctions) if (fn.wrapper !== undefined && (fn.wrapper.assigns & read) === 0) fn.wrapper = undefined;
}

// Whether it writes what a visitor changes in the element, which a pass for another state would take back.
function movesByVisitor(component: ComponentWork): boolean {
  return [component, ...listsIn(component)].some(({ bindings }) => bindings.some(({ target }) => (target.kind === "text" && target.edited === true) || ("name" in target && (target.name === "open" || target.name === "value" || target.name === "checked"))));
}

export function planFlush(work: Work): void {
  for (const component of liveComponents(work)) {
    if (work.input.part === undefined) setFirst(component);
    dropUnread(component);
    if (!isPushed(component)) {
      const kept = component.receives.reduce((all, { state }) => (state === undefined ? all : all | (1 << state.bit)), 0);
      for (const binding of component.bindings) binding.mask &= ~kept;
    }
    const masks = new Set([...component.bindings, ...component.conditionals, ...component.projections, ...component.lists].map(({ mask }) => mask));
    const reentrant = movesRunHandlers(component);
    const selects = component.lists.some(({ given, mask }) => (mask & ~given) !== 0);
    const isMovedBeside = component.states.some(({ origin, bit }) => origin === "context" && [...masks].some((mask) => (mask & (1 << bit)) === 0));
    const masked = (work.input.part === undefined && (component.controls.meets.length > 0 || metLists(component).length > 0)) || masks.size > 1 || (movesByVisitor(component) && component.assignments.some(({ mask }) => [...masks].some((own) => (mask & ~own) !== 0))) || reentrant || selects || (isPushed(component) && !(component.passive && !isMovedBeside && component.starts.length === 0 && component.lists.length + component.projections.length === 0)) || component.effects.some((effect) => effect.mask !== 0) || component.derived.some((derived) => derived.mixed.length > 0 || isComputedConstant(work, component, derived));
    for (const list of listsIn(component)) {
      const { elements, bindings, conditionals, lists } = list;
      list.fill = blocksOf({ elements, bindings, conditionals, projections: [], lists, syntax: component.syntax }, undefined, false);
    }
    component.flush = work.input.part === undefined ? { blocks: blocksOf(component, undefined, masked), reentrant } : { blocks: [], reentrant: false };
  }
}
