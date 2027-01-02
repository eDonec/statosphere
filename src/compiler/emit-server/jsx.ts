import { isHeldTag } from "../analyse/forms.ts";
import type { ClientList, Conditional, Projection, RowPart, TagUse } from "../analyse/model.ts";
import { contains, rangeOf, refusalOf } from "../analyse/index.ts";
import { hostNames } from "../analyse/tags.ts";
import { type Diagnostic, location } from "../diagnostics/index.ts";
import ss1010 from "../diagnostics/ss1010.ts";
import ss1011 from "../diagnostics/ss1011.ts";
import {
  booleanAttribute,
  booleanAttributes,
  decodeReferences,
  isUrlAttribute,
  newlineEaters,
  rawTextElements,
  reactAttributeNames,
  valueElements,
  voidElements,
  writesFalse,
} from "../html-tables.ts";
import type { Splice } from "../splice.ts";
import {
  attributeValue,
  type Child,
  type ComponentFunction,
  declarationAround,
  type Expression,
  findJsxAttribute,
  functionNameOf,
  groups,
  handlerAt,
  handlerIn,
  identifiersIn,
  isFunctionLikeDeclaration,
  isHandlerName,
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxSpreadAttribute,
  isStringLiteral,
  type JsxAttribute,
  jsxAttributeName,
  type JsxElement,
  type JsxFragment,
  type JsxSelfClosingElement,
  type JsxSpreadAttribute,
  type JsxTagged,
  jsxTagName,
  type Node,
  propsBase,
  providedContext,
  renamings,
  significant,
  type SlotUse,
  slotUses,
  type SourceFile,
  unwrap,
  waitsForSide,
} from "../ts/nodes.ts";
import { writeBranch } from "./branches.ts";
import { writeList, writeRows } from "./lists.ts";
import { writeArguments } from "./markers.ts";
import { writeSkeleton } from "./parts.ts";
import { headToken } from "../../render/tokens.ts";
import { type HeadKey, type HeadTarget, headKey } from "./head.ts";

export type JsxNode = JsxElement | JsxSelfClosingElement | JsxFragment;

export interface ServerEmit {
  skeleton?: boolean;
  // The callbacks of the rows whose templates are being written, which have no item to read.
  itemless?: readonly Node[];
  readonly file: string;
  readonly out: Splice;
  readonly helpers: Set<string>;
  readonly diagnostics: Diagnostic[];
  readonly headNames: ReadonlySet<string>;
  tags: readonly TagUse[];
  readonly headTargets: readonly HeadTarget[];
  live: LiveParts | undefined;
  treeOf(file: string): SourceFile;
  side: SideState;
  outside?: boolean;
  readsContext?: boolean;
  emitNode(node: Node): void;
  // The functions of the browser that the build writes as `$given`.
  givenFor: Set<Node>;
  // Of a provider of a context that follows state elsewhere: when its own value stays as the build wrote it.
  stillOf(opening: JsxTagged): string | undefined;
  functions: ReadonlySet<string>;
  untold: readonly number[];
}

export type Piece = string | (() => void);

export interface LiveParts {
  after(opening: JsxTagged): readonly Piece[];
  // Whether what `after` gives may write the place of a `load`, which a behaviour in a spread takes over.
  mayBePlace(opening: JsxTagged): boolean;
  // Writes the attributes of the live component that returns this tag as its root.
  core(opening: JsxTagged): (() => void) | undefined;
  // The ids and the attributes of the template that stands before what a component with no element of its own returns.
  anchor(node: Node): { ids: string; still: string | undefined; pieces: readonly Piece[] } | undefined;
  skipsHandlers(opening: JsxTagged): boolean;
  island(opening: JsxTagged): boolean;
  // The name of the live component whose root the tag is, as code.
  rootOf(opening: JsxTagged): string | undefined;
  own(opening: JsxTagged): { test: string; pieces: readonly Piece[] } | undefined;
  // Whether it gives a function that the build and the browser call.
  isShared(attribute: JsxAttribute): string | undefined;
  isSettled(attribute: JsxAttribute): boolean;
  // Whether it gives a function under another name than `on*` that changes state, which the build does not call.
  inRow(opening: JsxTagged): { part: RowPart; mark: readonly Piece[] } | undefined;
  // The root of a form in which nothing is live, which carries the mark of a parent.
  isIdle(opening: JsxTagged): boolean;
  rowMark(opening: JsxTagged): readonly Piece[] | undefined;
  // The test for a use that has no root, or nothing for a component that always has one.
  bare(node: Node): string | undefined;
  // Whether a built row leaves the template of this list in it empty.
  borrows(list: ClientList, site: Node): boolean;
  provided(root: Node): readonly string[];
  projection(expression: Node): [Projection, number] | undefined;
  clientList(expression: Node): ClientList | undefined;
  isRow(element: Node, side: SideState): boolean;
  // The place of a row among the elements a row of its list can be.
  shapeOf(element: Node): number | undefined;
  wrapper(expression: Node): readonly Piece[] | undefined;
  branch(expression: Node): Conditional | undefined;
  isInRow(conditional: Conditional): boolean;
  isBinding(expression: Node): boolean;
  // What a `<Slot>` changes in the browser, where the compiler sees none of it on the element.
  unmixed(opening: JsxTagged): readonly string[];
  withheld(spread: Node): readonly string[];
  // Whether the child is given a function that the build calls with the value: always, or by this test.
  calledAt(expression: Node): true | string | undefined;
  // For what a behaviour is given in this place: the marker that it writes, where no component takes one.
  behaviourAt(expression: Node): readonly Piece[] | undefined;
  urlsOf(spread: Node): readonly { prop: string; text: string }[];
  // The marker of a side that is a component, and the highest marker inside a side.
  mark(marker: number, side: Node): readonly Piece[] | undefined;
  // The test of a binding, a branch, a list or a field that reads what may have no value in this build.
  late(node: Node): string | undefined;
  // Whether this is the value of a field that a provider gives or of a constant that follows one, and the test of a provider whose fields may have none yet.
  isField(node: Node): boolean;
  unfilled(opening: JsxTagged): string | undefined;
  // The fields of a provider that follow state, where not every one does.
  moves(opening: JsxTagged): string | undefined;
  holds(node: Node): boolean;
  // The same for what a component is given; `known` is what always has a value.
  fed(opening: JsxTagged): string | undefined;
  // The live props of a component in a row that the first pass of the list gives a value, as the bits of `$k`.
  sent(opening: JsxTagged): number;
  last(side: Node): number;
  markerOf(marker: number, side: Node): string;
  // Whether an element of a row has its marker in the HTML.
  isMarked(marker: number, side: Node): boolean;
}

// What the build knows of the side being written: shown, left out of the page, or decided by `$on` at render.
export type SideState = "on" | "off" | "either";

const bareAmpersand = /&(?!#[0-9]+;|#[xX][0-9a-fA-F]+;|[A-Za-z][A-Za-z0-9]*;)/g;

function escapeConstant(raw: string, attribute: boolean): string {
  const text = raw.replace(bareAmpersand, "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return attribute ? text.replaceAll('"', "&quot;") : text;
}

export function literal(text: string): string {
  return JSON.stringify(text).replace(/[\uE000\uE001]/g, (c) => `\\u${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function merge(pieces: readonly Piece[]): Piece[] {
  const merged: Piece[] = [];
  for (const piece of pieces) {
    const previous = merged.at(-1);
    if (typeof piece === "string" && typeof previous === "string") merged[merged.length - 1] = previous + piece;
    else if (piece !== "") merged.push(piece);
  }
  return merged;
}

function writeCall(e: ServerEmit, name: string, pieces: readonly Piece[]): void {
  e.helpers.add(name);
  e.out.insert(`${name}(`);
  writePieces(e, pieces);
  e.out.insert(")");
}

// Opens a call that needs the render context. Outside a component there is none yet, so the helper is called when there is.
function openCall(e: ServerEmit, name: string): void {
  e.helpers.add(name);
  if (e.outside === true) e.helpers.add("$y").add("$at");
  e.out.insert(e.outside === true ? `$y(${name}, ` : `${name}(`);
}

// The condition under which the value of a binding exists while the page is rendered, or undefined when it always does.
export function guardOf(e: ServerEmit, node: Node): string | undefined {
  const late = e.live?.late(node);
  const guards = [...(e.side === "either" ? ["$on"] : []), ...(late === undefined ? [] : [late])];
  return guards.length === 0 ? undefined : guards.join(" && ");
}

function fedText(e: ServerEmit, opening: JsxTagged): string | undefined {
  const fed = e.live?.fed(opening);
  if (fed === undefined) return undefined;
  if (e.side === "off") return "false";
  const guards = [...(fed === "known" ? [] : [fed]), ...(e.side === "either" ? ["$on"] : [])];
  return guards.length === 0 ? undefined : guards.join(" && ");
}

function contextOf(e: ServerEmit): string {
  if (e.outside === true) return "$at";
  e.readsContext = true;
  return "$ctx";
}

// Outside a component there is no page to report to, so the check stops the build itself.
export const reportsTo = (e: ServerEmit): string => (e.outside === true ? "undefined" : contextOf(e));

export function writePieces(e: ServerEmit, pieces: readonly Piece[]): void {
  merge(pieces).forEach((piece, index) => {
    if (index > 0) e.out.insert(", ");
    if (typeof piece === "string") e.out.insert(literal(piece));
    else piece();
  });
}

// What is written for an element maps to the element, so a frame in it names the line of its tag.
function from(e: ServerEmit, node: Node, write: () => void): void {
  const around = e.out.glue(node.getStart());
  write();
  e.out.glue(around);
}

export function emitJsx(e: ServerEmit, node: JsxNode, first: readonly Piece[] = []): void {
  from(e, node, () => writeJsx(e, node, first));
}

// JSX outside a component stands in no function that notes the module for its stylesheets, so `notes` asks for that.
export function emitTop(e: ServerEmit, node: JsxNode, outside: boolean, notes = false): void {
  const around = e.outside ?? false;
  e.outside = outside;
  const note = (): void => {
    openCall(e, "$f");
    e.out.insert(`${contextOf(e)}, $file)`);
  };
  emitJsx(e, node, notes ? [note] : []);
  e.outside = around;
}

function writeJsx(e: ServerEmit, node: JsxNode, first: readonly Piece[]): void {
  const pieces: Piece[] = [...first];
  nodePieces(e, node, pieces);
  const key = !isJsxFragment(node) && e.live?.isRow(node, e.side) === true ? findJsxAttribute(openingOf(node), "key") : undefined;
  if (key !== undefined) {
    e.helpers.add("$row");
    const shape = e.live?.shapeOf(node);
    e.out.insert(shape === undefined ? "$row(" : `$row("${shape}:" + (`);
    writeValue(e, key);
    if (shape !== undefined) e.out.insert(")");
    e.out.insert(", ");
  }
  const anchor = e.live?.anchor(node);
  if (anchor !== undefined) {
    e.helpers.add("$anchor");
    e.out.insert(`$anchor(${anchor.still === undefined ? "" : `${anchor.still} ? undefined : `}${literal(anchor.ids)}, `);
    writeCall(e, "$h", anchor.pieces);
    e.out.insert(", ");
  }
  const provided = e.live?.provided(node) ?? [];
  if (provided.length > 0) {
    e.helpers.add("$o");
    e.out.insert(`$o([${provided.join(", ")}], `);
  }
  writeCall(e, "$h", pieces);
  if (provided.length > 0) e.out.insert(")");
  if (anchor !== undefined) e.out.insert(")");
  if (key !== undefined) e.out.insert(")");
}

function openingOf(node: JsxElement | JsxSelfClosingElement): JsxTagged {
  return isJsxElement(node) ? node.openingElement : node;
}

function nodePieces(e: ServerEmit, node: JsxNode, pieces: Piece[]): void {
  const own: Piece[] = [];
  ownPieces(e, node, own);
  pieces.push(...own.map((piece) => (typeof piece === "string" ? piece : () => from(e, node, piece))));
}

function ownPieces(e: ServerEmit, node: JsxNode, pieces: Piece[]): void {
  if (isJsxFragment(node)) {
    childrenPieces(e, significant(node.children), pieces, undefined);
    return;
  }
  const opening = openingOf(node);
  const children = isJsxElement(node) ? significant(node.children) : [];
  const names = hostNames(e.tags, opening);
  if (names !== undefined) {
    hostPieces(e, node, opening, names, children, pieces);
  } else if (e.headNames.has(jsxTagName(opening))) {
    pieces.push(() => writeHead(e, flatten(children)));
  } else if (providedContext(opening) !== undefined) {
    pieces.push(() => writeProvider(e, opening, children));
  } else {
    pieces.push(() => writeComponent(e, opening, children));
  }
}

function childPieces(e: ServerEmit, child: Child, pieces: Piece[]): void {
  const { node } = child;
  if (child.text !== undefined) {
    pieces.push(escapeConstant(child.text, false));
  } else if (isJsxExpression(node)) {
    const expression = node.expression as Expression;
    const conditional = e.live?.branch(expression);
    if (conditional !== undefined) {
      pieces.push(() => writeBranch(e, expression, conditional));
      return;
    }
    const projection = e.live?.projection(expression);
    if (projection !== undefined) {
      pieces.push(() => writeList(e, expression, ...projection));
      return;
    }
    const list = e.live?.clientList(expression);
    if (list !== undefined) {
      pieces.push(() => writeRows(e, expression, list));
      return;
    }
    const wrapper = e.live?.wrapper(node);
    if (wrapper !== undefined) pieces.push("<span", ...wrapper, ">");
    if (e.side !== "off" || e.live?.isBinding(expression) !== true) {
      pieces.push(() => {
        e.helpers.add("$t");
        e.out.insert("$t(");
        e.emitNode(expression);
        e.out.insert(")");
      });
    } else if (e.skeleton) pieces.push(" ");
    if (wrapper !== undefined) pieces.push("</span>");
  } else {
    nodePieces(e, node as JsxNode, pieces);
  }
}

function childrenPieces(e: ServerEmit, children: readonly Child[], pieces: Piece[], target: HeadTarget | undefined): void {
  if (target !== undefined && target.after === undefined) pieces.push(headToken);
  for (const child of children) {
    childPieces(e, child, pieces);
    if (target !== undefined && target.after === child.node) pieces.push(headToken);
  }
}

function hostPieces(
  e: ServerEmit,
  node: JsxElement | JsxSelfClosingElement,
  opening: JsxTagged,
  names: readonly string[],
  children: readonly Child[],
  pieces: Piece[],
): void {
  const tag = names[0] as string;
  const isVoid = voidElements.has(tag);
  if (isHostTag(opening)) {
    pieces.push(`<${tag}`);
    contentPieces(e, node, opening, tag, children, pieces);
    if (!isVoid) pieces.push(`</${tag}>`);
    return;
  }
  const inner: Piece[] = [() => writeName(e, opening, names)];
  contentPieces(e, node, opening, tag, children, inner);
  if (isVoid) pieces.push("<", ...inner);
  else pieces.push(() => writeCall(e, "$e", inner));
}

export function positionOf(node: Node): string {
  return literal(location(node.getSourceFile().text, "", node.getStart()).slice(1));
}

function writeLoad(e: ServerEmit, load: JsxAttribute): void {
  e.helpers.add("$l");
  e.out.insert("$l(");
  writeValue(e, load);
  e.out.insert(`, $file, ${positionOf(load)})`);
}

function writeUse(e: ServerEmit, opening: JsxTagged, use: JsxAttribute): void {
  const load = findJsxAttribute(opening, "load");
  openCall(e, "$use");
  e.out.insert(`${contextOf(e)}, `);
  writeValue(e, use);
  e.out.insert(`, $file, ${use.getStart()}, ${positionOf(use)}`);
  if (load !== undefined) {
    e.out.insert(", ");
    writeLoad(e, load);
  }
  const root = e.live?.rootOf(opening);
  if (root !== undefined) e.out.insert(`${load === undefined ? ", undefined" : ""}, ${root}`);
  e.out.insert(")");
}

function writeName(e: ServerEmit, opening: JsxTagged, names: readonly string[]): void {
  const { tagName } = opening;
  const at = tagName.getStart();
  e.helpers.add("$n");
  e.out.insert("$n(");
  const slot = slotUses.get(opening);
  if (slot === undefined) e.out.copy(at, tagName.end);
  else e.emitNode(slot.value);
  e.out.insert(`, [${names.map(literal).join(", ")}], $file, ${positionOf(tagName)})`);
}

function contentPieces(
  e: ServerEmit,
  node: JsxElement | JsxSelfClosingElement,
  opening: JsxTagged,
  tag: string,
  between: readonly Child[],
  pieces: Piece[],
): void {
  const slot = slotUses.get(opening);
  const children = slot === undefined ? between : [];
  const skipsHandlers = e.live?.skipsHandlers(opening) === true;
  const use = findJsxAttribute(opening, "use");
  const held = valueElements.has(tag) ? heldValue(opening) : undefined;
  const isWritten = (attribute: JsxAttribute): boolean => {
    const name = jsxAttributeName(attribute);
    return !(name === "key" || name === "ref" || name === "use" || name === "load" || (attribute === held && !isSpreadValue) || (isHandlerName(name) && (skipsHandlers || handlerAt(attributeValue(attribute)) !== undefined)));
  };
  const { properties } = opening.attributes;
  const spread = properties.find(isJsxSpreadAttribute);
  const own = properties.slice(properties.findLastIndex(isJsxSpreadAttribute) + 1).filter(isJsxAttribute);
  const isOverSpread = held !== undefined && own.includes(held);
  const isSpreadValue = spread !== undefined && valueElements.has(tag) && !isOverSpread;
  const takesChildren = spread !== undefined && (children.length === 0 || isSpreadValue);
  const written: Piece[] = takesChildren ? [] : pieces;
  const after = e.live?.after(opening) ?? [];
  const isBefore = spread !== undefined && !takesChildren && !(use !== undefined && own.includes(use)) && e.live?.mayBePlace(opening) === true;
  if (spread !== undefined) {
    const given = properties.slice(0, properties.length - own.length).filter((property) => !isJsxAttribute(property) || property === use || isWritten(property));
    const urls = slot !== undefined ? [] : given.flatMap((property) => (isJsxSpreadAttribute(property) ? (e.live?.urlsOf(property.expression) ?? []) : []));
    const writeGiven = (): void => slot !== undefined ? writeSlot(e, tag, opening, slot, spread, given, between) : writeSpread(e, tag, spread, given, [...own.map(jsxAttributeName), ...urls.map(({ prop }) => prop)]);
    const uses = (use !== undefined && own.includes(use)) ? [] : useEntries(e, opening);
    const later: Piece[] = urls.map(({ prop, text }) => () => {
      e.helpers.add("$url");
      e.out.insert(`$url(${literal(prop.toLowerCase())}, ${text}, ${literal(tag)})`);
    });
    for (const attribute of own) if (isWritten(attribute)) attributePieces(e, attribute, tag, later);
    if (isBefore) later.push(...after);
    if (later.length > 0) uses.push(() => writeLater(e, later));
    if (takesChildren) {
      written.push(writeGiven, () => {
        const entries = [...ownEntries(e, e.live?.island(opening) === true, isOverSpread ? held : undefined, children, e.headTargets.some(({ element }) => element === node)), ...uses];
        if (entries.length === 0) e.out.insert("undefined");
        else writeEntries(e, entries);
      });
    }
    else {
      written.push(() => {
        openCall(e, "$s");
        writeGiven();
        if (uses.length > 0) {
          e.out.insert(", ");
          writeEntries(e, uses);
        }
        e.out.insert(")");
      });
    }
  }
  if (spread === undefined) for (const attribute of own) if (isWritten(attribute)) attributePieces(e, attribute, tag, written);
  if (!isBefore) written.push(...after);
  if (use !== undefined && (spread === undefined || own.includes(use))) written.push(() => writeUse(e, opening, use));
  if (takesChildren) {
    pieces.push(() => {
      openCall(e, "$w");
      writePieces(e, written);
      e.out.insert(")");
    });
    return;
  }
  pieces.push(">");
  if (voidElements.has(tag)) {
    const first = children[0];
    const last = children.at(-1);
    if (first !== undefined && last !== undefined) {
      e.diagnostics.push({
        code: ss1011.code,
        severity: ss1011.severity,
        file: e.file,
        start: first.node.getStart(),
        end: last.node.end,
        message: ss1011.message(jsxTagName(opening)),
        fix: ss1011.fix(jsxTagName(opening)),
      });
    }
    return;
  }
  if (rawTextElements.has(tag)) rawTextPieces(e, tag, children, pieces);
  else {
    const island = e.live?.island(opening) === true;
    const inner: Piece[] = island ? [() => e.out.insert("$data")] : pieces;
    if (held !== undefined) heldPieces(e, held, tag, children, inner);
    else if (newlineEaters.has(tag)) keptNewlinePieces(e, children, inner);
    else childrenPieces(e, children, inner, e.headTargets.find(({ element }) => element === node));
    if (island) pieces.push(() => writeCall(e, "$d", inner));
  }
}

function keptNewlinePieces(e: ServerEmit, children: readonly Child[], pieces: Piece[]): void {
  const inner: Piece[] = [];
  childrenPieces(e, children, inner, undefined);
  if (typeof inner[0] === "function") pieces.push(() => writeCall(e, "$nl", inner));
  else pieces.push(...inner);
}

function heldValue(opening: JsxTagged): JsxAttribute | undefined {
  return opening.attributes.properties.filter(isJsxAttribute).find((attribute) => jsxAttributeName(attribute).toLowerCase() === "value");
}

function heldPieces(e: ServerEmit, held: JsxAttribute, tag: string, children: readonly Child[], pieces: Piece[]): void {
  const first = children[0];
  if (tag === "textarea" && first !== undefined) {
    e.diagnostics.push(
      refusalOf(
        e.file,
        rangeOf(first.node),
        "A `<textarea>` with both `value` and children",
        "It takes its text from `value` or from its children, not from both.",
        `Remove the children and keep \`${held.getText()}\`.`,
      ),
    );
    return;
  }
  const value = held.initializer !== undefined && isJsxExpression(held.initializer) ? held.initializer.expression : undefined;
  if (e.side === "off" && value !== undefined && e.live?.isBinding(value) === true) {
    childrenPieces(e, children, pieces, undefined);
    return;
  }
  const inner: Piece[] = [() => writeValue(e, held)];
  childrenPieces(e, children, inner, undefined);
  pieces.push(() => writeCall(e, tag === "select" ? "$select" : "$textarea", inner));
}

function rawTextPieces(e: ServerEmit, tag: string, children: readonly Child[], pieces: Piece[]): void {
  const first = children[0];
  const last = children.at(-1);
  if (first === undefined || last === undefined) return;
  pieces.push(() => {
    openCall(e, "$r");
    e.out.insert(`${contextOf(e)}, ${literal(tag)}, $file, ${first.node.getStart()}, ${last.node.end}`);
    for (const child of children) {
      if (e.side === "off" && isJsxExpression(child.node) && e.live?.isBinding(child.node.expression as Expression) === true) continue;
      e.out.insert(", ");
      if (child.text !== undefined) e.out.insert(literal(decodeReferences(child.text)));
      else if (isJsxExpression(child.node)) e.emitNode(child.node.expression as Expression);
      else emitJsx(e, child.node as JsxNode);
    }
    e.out.insert(")");
  });
}

function constantAttribute(name: string, value: string | true): string {
  if (booleanAttributes.has(name)) return booleanAttribute(name, value);
  if (value === true) return writesFalse(name) ? ` ${name}="true"` : ` ${name}=""`;
  return ` ${name}="${escapeConstant(value, true)}"`;
}

// What ends the call that keeps names out of a spread. For a spread of the props it names the component, whose user can leave them out.
function withoutEnd(tag: string, names: readonly string[], spread: JsxSpreadAttribute): string {
  const base = propsBase(spread.expression);
  const part = base === undefined ? undefined : functionNameOf(base.of as ComponentFunction);
  return `, ${literal(tag)}, [${names.map(literal).join(", ")}], $file, ${positionOf(spread)}${part === undefined ? "" : `, ${literal(part)}`})`;
}

function isBound(e: ServerEmit, property: JsxAttribute | JsxSpreadAttribute): boolean {
  const value = isJsxAttribute(property) && property.initializer !== undefined && isJsxExpression(property.initializer) ? property.initializer.expression : undefined;
  return value !== undefined && e.live?.isBinding(value) === true;
}

const boundBefore = (e: ServerEmit, given: readonly (JsxAttribute | JsxSpreadAttribute)[], spread: JsxSpreadAttribute): string[] => [
  ...new Set([...given.slice(0, given.indexOf(spread)).filter(isJsxAttribute).filter((attribute) => isBound(e, attribute)).map(jsxAttributeName), ...(e.live?.withheld(spread) ?? [])]),
];

// A spread of an object that must not hold these names.
function writeWithout(e: ServerEmit, tag: string, names: readonly string[], spread: JsxSpreadAttribute, write = (): void => e.emitNode(spread.expression)): void {
  if (names.length > 0) e.helpers.add("$without");
  e.out.insert(names.length > 0 ? "...$without(" : "...");
  write();
  if (names.length > 0) e.out.insert(withoutEnd(tag, names, spread));
}

// Attributes before the last spread go into its object, where a later one wins; the names written after it are taken out.
function writeSpread(e: ServerEmit, tag: string, spread: Node, given: readonly (JsxAttribute | JsxSpreadAttribute)[], names: readonly string[]): void {
  e.out.insert(`${literal(tag)}, { `);
  given.filter((property) => e.side !== "off" || !isBound(e, property)).forEach((property, index) => {
    if (index > 0) e.out.insert(", ");
    if (isJsxSpreadAttribute(property)) {
      writeWithout(e, tag, boundBefore(e, given, property), property);
    } else {
      checkName(e, property);
      e.out.insert(`${propertyKey(jsxAttributeName(property))}: `);
      writeValue(e, property);
    }
  });
  for (const name of new Set(names.flatMap((name) => (/^on/i.test(name) ? [name] : [name, name.toLowerCase()])))) e.out.insert(`, ${propertyKey(name)}: undefined`);
  e.out.insert(` }, ${contextOf(e)}, $file, ${spread.getStart()}, ${positionOf(spread)}`);
}

function writeMerge(e: ServerEmit, slot: SlotUse, opening: JsxTagged, urls: readonly string[] = []): void {
  e.out.insert(`, ${slot.base ?? "undefined"}, ${slot.prop === undefined ? "undefined" : literal(slot.prop)}, `);
  e.emitNode(slot.value);
  const unmixed = e.live?.unmixed(opening) ?? [];
  e.out.insert(`, $file, ${positionOf(opening)}${unmixed.length + urls.length === 0 ? "" : `, ${JSON.stringify(unmixed)}`}${urls.length === 0 ? "" : `, ${JSON.stringify(urls)}`})`);
}

// The attributes of a `<Slot>` whose element is no component, under those that the element has of its own.
function writeSlot(e: ServerEmit, tag: string, opening: JsxTagged, slot: SlotUse, spread: Node, given: readonly (JsxAttribute | JsxSpreadAttribute)[], children: readonly Child[]): void {
  e.helpers.add("$slot");
  e.out.insert(`${literal(tag)}, $slot({`);
  const entries: (() => void)[] = given.filter((property) => !isJsxSpreadAttribute(property) || property.expression !== slot.value).map((property) => () => {
    if (isJsxSpreadAttribute(property)) {
      writeWithout(e, tag, boundBefore(e, given, property), property);
      return;
    }
    checkName(e, property);
    e.out.insert(`${propertyKey(jsxAttributeName(property))}: `);
    writeValue(e, property);
  });
  if (children.length > 0) entries.push(() => {
    e.out.insert("children: ");
    writeGivenChildren(e, children);
  });
  entries.forEach((entry, index) => {
    e.out.insert(index === 0 ? " " : ", ");
    entry();
  });
  e.out.insert(entries.length === 0 ? "}" : " }");
  const urls = given.flatMap((property) => {
    if (isJsxSpreadAttribute(property)) return (e.live?.urlsOf(property.expression) ?? []).map(({ prop }) => prop.toLowerCase());
    const name = jsxAttributeName(property).toLowerCase();
    const value = property.initializer !== undefined && isJsxExpression(property.initializer) ? property.initializer.expression : undefined;
    return isUrlAttribute(name, tag) && value !== undefined && e.live?.isBinding(value) === true ? [name] : [];
  });
  writeMerge(e, slot, opening, [...new Set(urls)]);
  e.out.insert(`, ${contextOf(e)}, $file, ${spread.getStart()}, ${positionOf(spread)}`);
}

// What goes with the children `$w` finds in the object.
function ownEntries(e: ServerEmit, island: boolean, held: JsxAttribute | undefined, children: readonly Child[], isHead: boolean): (() => void)[] {
  const value = held?.initializer !== undefined && isJsxExpression(held.initializer) ? held.initializer.expression : undefined;
  const isLeftOut = e.side === "off" && value !== undefined && e.live?.isBinding(value) === true;
  const entries: (() => void)[] = [];
  if (island) entries.push(() => e.out.insert("data: $data"));
  if (isHead) entries.push(() => e.out.insert(`before: ${literal(headToken)}`));
  if (held !== undefined && !isLeftOut) {
    entries.push(() => {
      e.out.insert("value: ");
      writeValue(e, held);
    });
  }
  if (children.length > 0) {
    entries.push(() => {
      const inner: Piece[] = [];
      childrenPieces(e, children, inner, undefined);
      e.out.insert("children: ");
      writeCall(e, "$h", inner);
    });
  }
  return entries;
}

// The attributes after the last spread, which the behaviour of a spread follows.
function writeLater(e: ServerEmit, later: readonly Piece[]): void {
  // Outside a component an address is no text yet, so `$s` gets the pieces and not a text of them.
  if (e.outside === true) {
    e.out.insert("later: [");
    writePieces(e, later);
    e.out.insert("]");
    return;
  }
  const isOne = merge(later).length === 1;
  e.out.insert(isOne ? "later: " : "later: [");
  writePieces(e, later);
  if (!isOne) e.out.insert('].join("")');
}

// What the behaviour of a spread needs to know of the element.
function useEntries(e: ServerEmit, opening: JsxTagged): (() => void)[] {
  const root = e.live?.rootOf(opening);
  const load = findJsxAttribute(opening, "load");
  const entries: (() => void)[] = [];
  if (root !== undefined) entries.push(() => e.out.insert(`root: ${root}`));
  if (load !== undefined) {
    entries.push(() => {
      e.out.insert("load: ");
      writeLoad(e, load);
      e.out.insert(`, loadAt: ${load.getStart()}`);
    });
  }
  return entries;
}

function writeEntries(e: ServerEmit, entries: readonly (() => void)[]): void {
  e.out.insert("{ ");
  entries.forEach((entry, index) => {
    if (index > 0) e.out.insert(", ");
    entry();
  });
  e.out.insert(" }");
}

function checkName(e: ServerEmit, attribute: JsxAttribute): void {
  const name = jsxAttributeName(attribute);
  const html = reactAttributeNames.get(name);
  if (html !== undefined) {
    const written = html + attribute.getText().slice(name.length);
    e.diagnostics.push({
      code: ss1010.code,
      severity: ss1010.severity,
      file: e.file,
      start: attribute.name.getStart(),
      end: attribute.name.end,
      message: ss1010.message(name, html, written),
      fix: ss1010.fix(name, html, written),
    });
  }
}

function attributePieces(e: ServerEmit, attribute: JsxAttribute, tag: string, pieces: Piece[]): void {
  checkName(e, attribute);
  const name = jsxAttributeName(attribute);
  const value = attribute.initializer;
  const bound = value !== undefined && isJsxExpression(value) ? value.expression : undefined;
  if (e.side === "off" && bound !== undefined && e.live?.isBinding(bound) === true) return;
  const lower = name.toLowerCase();
  if (isUrlAttribute(lower, tag) && bound !== undefined && e.live?.isBinding(bound) === true) {
    pieces.push(() => {
      e.helpers.add("$url");
      e.out.insert(`$url(${literal(lower)}, `);
      writeValue(e, attribute);
      e.out.insert(`, ${literal(tag)})`);
    });
  } else if (isUrlAttribute(lower, tag)) {
    pieces.push(() => {
      openCall(e, "$u");
      e.out.insert(`${literal(lower)}, `);
      writeValue(e, attribute);
      e.out.insert(`, ${contextOf(e)}, $file, ${attribute.getStart()}, ${literal(tag)})`);
    });
  } else if (value === undefined) {
    pieces.push(constantAttribute(name, true));
  } else if (isStringLiteral(value)) {
    pieces.push(constantAttribute(name, value.text));
  } else {
    pieces.push(() => {
      e.helpers.add("$a");
      e.out.insert(`$a(${literal(name)}, `);
      writeValue(e, attribute);
      e.out.insert(")");
    });
  }
}

function writeValue(e: ServerEmit, attribute: JsxAttribute): void {
  const value = attribute.initializer;
  if (value === undefined) e.out.insert("true");
  else if (isStringLiteral(value)) e.out.insert(literal(decodeReferences(value.text)));
  else if (isJsxExpression(value)) {
    if (value.expression === undefined) e.out.insert("undefined");
    else e.emitNode(value.expression);
  } else emitJsx(e, value);
}

export function propertyKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : literal(name);
}

function writeComponent(e: ServerEmit, opening: JsxTagged, children: readonly Child[]): void {
  const row = e.live?.inRow(opening);
  const mark = row?.mark ?? e.live?.rowMark(opening) ?? [];
  const skeleton = row !== undefined && e.side === "off";
  const isMarked = mark.length > 0 || skeleton;
  const idle = e.live?.isIdle(opening) === true;
  if (idle) {
    e.helpers.add("$bare").add("$h").add("$t");
    e.out.insert("$t($bare($ctx, $own, $h(");
  }
  if (isMarked) {
    e.helpers.add("$m");
    e.out.insert("$m([");
    writePieces(e, mark);
    e.out.insert("], ");
  }
  if (skeleton) writeSkeleton(e, row.part, e.treeOf(row.part.file));
  else writeCallOf(e, opening, children, row?.part.instance);
  if (isMarked) e.out.insert(")");
  if (idle) e.out.insert('), "element"))');
}

// The string that literal text is, or undefined where the page would not get its references back as they are written.
function stringOf(text: string): string | undefined {
  const value = decodeReferences(text);
  return !value.includes("\uE000") && value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") === escapeConstant(text, false) ? value : undefined;
}

// An only child is given as the value it is, unless the browser writes it too.
function writeGivenChildren(e: ServerEmit, children: readonly Child[]): void {
  const [only] = children;
  if (children.length === 1 && only !== undefined) {
    const text = only.text === undefined ? undefined : stringOf(only.text);
    if (text !== undefined) {
      e.out.insert(literal(text));
      return;
    }
    const { node } = only;
    const value = only.text === undefined && isJsxExpression(node) ? node.expression : undefined;
    const followed = value !== undefined && [e.live?.branch(value), e.live?.projection(value), e.live?.clientList(value), e.live?.wrapper(node), e.live?.isBinding(value) || undefined].some((found) => found !== undefined);
    if (value !== undefined && !followed) {
      e.emitNode(value);
      return;
    }
  }
  const pieces: Piece[] = [];
  childrenPieces(e, children, pieces, undefined);
  writeCall(e, "$h", pieces);
}

// Whether this is written for a row that has no item, which it reads.
export function readsItem({ itemless = [] }: ServerEmit, value: Node): boolean {
  return itemless.length > 0 && identifiersIn(value).some((id) => {
    const declared = declarationAround(id);
    return declared !== undefined && itemless.some((callback) => contains(callback, declared)) && !contains(value, declared);
  });
}

function writeCallOf(e: ServerEmit, opening: JsxTagged, children: readonly Child[], inRow = false): void {
  e.helpers.add("$k");
  e.out.insert("$k(");
  const slot = slotUses.get(opening);
  const isHeld = isHeldTag(opening.getSourceFile(), opening);
  if (isHeld) {
    e.helpers.add("$held");
    e.out.insert("$held(");
  }
  if (slot === undefined) e.out.copy(opening.tagName.getStart(), opening.tagName.end);
  else e.emitNode(slot.value);
  if (isHeld) e.out.insert(`, $file, ${opening.getStart()}, ${positionOf(opening)})`);
  if (slot !== undefined) e.helpers.add("$slot");
  e.out.insert(slot === undefined ? ", {" : ", $slot({");
  let count = 0;
  const separate = (): void => e.out.insert(count++ === 0 ? " " : ", ");
  const load = findJsxAttribute(opening, "load");
  for (const attribute of opening.attributes.properties) {
    if (isJsxAttribute(attribute) && ["key", "load"].includes(jsxAttributeName(attribute))) continue;
    if (slot !== undefined && isJsxSpreadAttribute(attribute) && attribute.expression === slot.value) continue;
    separate();
    if (isJsxSpreadAttribute(attribute)) {
      const { expression } = attribute;
      const group = groups.get(expression);
      const rename = group?.rename ?? renamings.get(expression);
      const withheld = [...new Set([...(e.live?.withheld(attribute) ?? []), ...(slot === undefined ? [] : boundBefore(e, opening.attributes.properties, attribute))])];
      writeWithout(e, jsxTagName(opening), withheld, attribute, () => {
        if (rename !== undefined) {
          e.helpers.add("$as");
          e.out.insert("$as(");
        }
        if (group?.rename?.from !== undefined) e.out.insert(group.name);
        else e.emitNode(expression);
        if (rename !== undefined) e.out.insert(`, ${rename.from === undefined ? "undefined" : literal(rename.from)}, ${literal(rename.to ?? "")})`);
      });
    } else {
      e.out.insert(`${propertyKey(jsxAttributeName(attribute))}: `);
      const { written, functions } = handlerIn(attribute, e.functions);
      const given = attributeValue(attribute);
      if (written) {
        e.helpers.add("$given");
        if (e.live?.isSettled(attribute) === true) {
          for (const found of functions) e.givenFor.add(found);
          writeValue(e, attribute);
        } else e.out.insert("$given");
      } else if (e.live?.isShared(attribute) !== undefined) {
        const isKept = e.live.isShared(attribute);
        e.helpers.add("$gives");
        e.out.insert("$gives(");
        if (given !== undefined && isFunctionLikeDeclaration(unwrap(given)) && readsItem(e, given)) e.out.insert("() => null");
        else writeValue(e, attribute);
        e.out.insert(isKept === "false" ? ")" : `, ${isKept})`);
      } else if (given !== undefined && e.untold.includes(given.getStart())) {
        e.helpers.add("$from");
        e.out.insert("$from(");
        writeValue(e, attribute);
        e.out.insert(`, $file, ${given.getStart()})`);
      } else writeValue(e, attribute);
    }
  }
  if (children.length > 0) {
    separate();
    e.out.insert("children: ");
    writeGivenChildren(e, children);
  }
  e.out.insert(count === 0 ? "}" : " }");
  if (slot !== undefined) {
    writeMerge(e, slot, opening);
  }
  const core = e.live?.core(opening);
  const own = e.live?.own(opening);
  const sent = e.side === "off" ? 0 : (e.live?.sent(opening) ?? 0);
  const fed = fedText(e, opening) ?? (sent === 0 ? undefined : "undefined");
  const writeOwn = (): void => {
    e.out.insert(own?.test ?? "");
    own?.pieces.forEach((piece, index) => {
      if (index > 0) e.out.insert(" + ");
      if (typeof piece === "string") e.out.insert(literal(piece));
      else piece();
    });
  };
  writeArguments(e.out, {
    ...(load !== undefined ? { $load: () => writeLoad(e, load) } : core !== undefined && { $load: () => e.out.insert("$load") }),
    ...(inRow ? { $own: () => e.out.insert('""') } : (core !== undefined ? { $own: core } : own !== undefined && { $own: writeOwn })),
    ...(fed !== undefined && { $got: () => e.out.insert(fed) }),
  });
  const waits = load !== undefined && slot === undefined;
  if (waits) {
    const given = own !== undefined || core !== undefined || inRow;
    if (fed === undefined) e.out.insert(given ? ", undefined" : ", undefined, undefined");
    e.out.insert(`, ${sent === 0 ? "undefined" : sent}, [$file, ${opening.getStart()}, ${opening.end}]`);
  } else if (sent !== 0) e.out.insert(`, ${sent}`);
  e.out.insert(")");
}

function writeProvider(e: ServerEmit, opening: JsxTagged, children: readonly Child[]): void {
  const context = providedContext(opening) as Node;
  const value = findJsxAttribute(opening, "value");
  openCall(e, "$p");
  e.out.insert(`${contextOf(e)}, `);
  e.out.copy(context.getStart(), context.end);
  e.out.insert(", ");
  if (value === undefined) e.out.insert("undefined");
  else writeValue(e, value);
  e.out.insert(", ");
  const pieces: Piece[] = [];
  childrenPieces(e, children, pieces, undefined);
  writeCall(e, "$h", pieces);
  const still = e.stillOf(opening);
  const moves = e.live?.moves(opening);
  const unfilled = e.live?.unfilled(opening);
  const waits = e.live !== undefined && value !== undefined && waitsForSide(attributeValue(value) ?? value);
  const filled = [...(waits && e.side === "either" ? ["$on"] : []), ...(unfilled === undefined ? [] : [unfilled])];
  const last = waits && e.side === "off" ? "false" : filled.length > 0 ? filled.join(" && ") : undefined;
  e.out.insert(`, $file, ${positionOf(opening.tagName)}${still === undefined && last === undefined && moves === undefined ? "" : `, ${still ?? "false"}`}${last === undefined && moves === undefined ? "" : `, ${last ?? "true"}`}${moves === undefined ? "" : `, ${literal(moves)}`})`);
}

function flatten(children: readonly Child[]): Child[] {
  return children.flatMap((child) =>
    isJsxFragment(child.node) ? flatten(significant(child.node.children)) : [child],
  );
}

function writeKey(e: ServerEmit, key: HeadKey): void {
  if (key === null || typeof key === "string") {
    e.out.insert(key === null ? "null" : literal(key));
    return;
  }
  const value = key.attribute.initializer;
  if (value !== undefined && isStringLiteral(value)) {
    e.out.insert(literal(key.prefix + decodeReferences(value.text)));
  } else {
    e.out.insert(`${literal(key.prefix)} + (`);
    writeValue(e, key.attribute);
    e.out.insert(")");
  }
}

function writeHead(e: ServerEmit, children: readonly Child[]): void {
  openCall(e, "$head");
  e.out.insert(`${contextOf(e)}, [`);
  children.forEach((child, index) => {
    if (index > 0) e.out.insert(", ");
    e.out.insert("[");
    writeKey(e, headKey(e.tags, child.node));
    e.out.insert(", ");
    const pieces: Piece[] = [];
    childPieces(e, child, pieces);
    writeCall(e, "$h", pieces);
    e.out.insert("]");
  });
  e.out.insert("])");
}
