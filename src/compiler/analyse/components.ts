import { relative, resolve, sep } from "node:path";
import ss1001 from "../diagnostics/ss1001.ts";
import {
  attributeValue,
  calledTags,
  type RootLeaf,
  declarationAround,
  type ComponentFunction,
  exportNameOf,
  functionNameOf,
  isArrowFunction,
  isBlock,
  isCallExpression,
  isClassLikeDeclaration,
  isComponentFunction,
  isFunctionDeclaration,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isJsxAttribute,
  jsxAttributeName,
  isJsxElement,
  isJsxElementLike,
  isJsxExpression,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  jsxOpenings,
  findJsxAttribute,
  jsxTagName,
  isReturnStatement,
  sidesOf,
  type JsxTagged,
  type Node,
  type ReturnStatement,
  rootLeaves,
  openingOf,
  isHostTag,
  isIdentifier,
  isVariableDeclaration,
  runeOf,
  providedContext,
  providedElement,
  headImportNames,
  significant,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { isLiveNode } from "./first.ts";
import { foreignElements, rawTextElements, voidElements } from "../html-tables.ts";
import { textLike, type Type } from "../ts/queries.ts";
import { holdsJsx } from "./classify.ts";
import { type ComponentSyntax, type ComponentWork, contains, type HostElement, liveComponents, rangeOf, reportAt, reportForm, type Work } from "./index.ts";
import { isFailedTag, isInFailedCall } from "./failed.ts";
import { factOf, mayGive } from "./load.ts";
import { givenTo, isPartlyFixed, readsFixed } from "./live-props.ts";
import { type Form, formsOf, heldBy, isInnerName, isUnseen, literalText, rootedLeaves, propsNeeded, splitAt } from "./forms.ts";
import { calledProps, type ComponentFact } from "./facts.ts";
import type { Place } from "./places.ts";
import { reflectedBy, usesShared } from "./shared.ts";
import { checkMembers, hostNames, isHostElement } from "./tags.ts";

export function isFunctionLike(node: Node): boolean {
  return isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node);
}

export function ownNodes(fn: ComponentFunction, visit: (node: Node) => boolean | undefined): void {
  walk(fn, (node) => {
    if (node !== fn && isComponentFunction(node)) return false;
    return visit(node);
  });
}

export const placeOf = (work: Work, fn: ComponentFunction): Place | undefined => work.input.places?.get(functionNameOf(fn) ?? "default");

function isLive(work: Work, fn: ComponentFunction): boolean {
  let live = placeOf(work, fn)?.gives === true || (givenTo(work, fn)?.size ?? 0) > 0 || usesShared(work, fn);
  ownNodes(fn, (node) => {
    if (live) return false;
    if (isLiveNode(node, (opening) => isHostElement(work.tags, opening), work.functions)) live = true;
    return undefined;
  });
  return live;
}

export function hostElementOf(work: Work, node: Node): HostElement | undefined {
  if (isJsxElement(node) && isHostElement(work.tags, node.openingElement)) return node;
  if (isJsxSelfClosingElement(node) && isHostElement(work.tags, node)) return node;
  return undefined;
}

export function returnsOf(fn: ComponentFunction): ReturnStatement[] {
  const found: ReturnStatement[] = [];
  const body = fn.body;
  if (body === undefined || !isBlock(body)) return found;
  walk(body, (node) => {
    if (isFunctionLike(node)) return false;
    if (isReturnStatement(node)) found.push(node);
    return undefined;
  });
  return found;
}

function emptySyntax(makes: readonly string[]): ComponentSyntax {
  return {
    makes,
    returns: [],
    returned: undefined,
    rootElement: undefined,
    apart: false,
    initials: new Map(),
    passed: new Map(),
    waiting: new Set(),
    derivedCalls: new Map(),
    own: new Map(),
    bodyFunctions: [],
    handlers: [],
    gives: [],
    provided: [],
    unread: new Set(),
    givenFor: new Map(),
    lifecycle: [],
    bindings: [],
    passes: [],
    hiding: new Set(),
    handlerFor: new Map(),
    bindingFor: new Map(),
    captureNodes: new Map(),
    captureElements: new Map(),
    captureFields: new Map(),
    captureNarrowed: new Map(),
    unbounded: false,
    loopIndex: new Map(),
    marked: new Map(),
    direct: new Set(),
    consumers: new Map(),
    fieldUses: new Map(),
    picked: new Map(),
    failed: new Set(),
  };
}

const siteFile = (work: Work, { file }: ComponentFact): string => relative(work.input.root, resolve(work.input.root, file)).split(sep).join("/");

// Settles which of the things a live component may return this pass compiles. The others are hidden from every later stage.
function chooseForm(work: Work, component: ComponentWork): void {
  const { fn, syntax } = component;
  if (work.input.part !== undefined) {
    syntax.returns = returnsOf(fn);
    if (syntax.returns.length > 1) return;
    const returned = fn.body !== undefined && !isBlock(fn.body) ? fn.body : syntax.returns[0]?.expression;
    syntax.returned = returned === undefined ? undefined : unwrap(returned);
    return;
  }
  const leaves = rootLeaves(fn);
  const rooted = rootedLeaves(work.input.tree, leaves);
  const values = work.input.tags?.get(functionNameOf(fn) ?? "default");
  const forms = formsOf(rooted, values, component.live ? splitAt(placeOf(work, fn)) : []);
  component.forms = Math.max(1, forms.length);
  component.form = Math.min(work.form, component.forms - 1);
  const form = forms[component.form];
  const first = leaves[0]?.node;
  syntax.returned = form?.leaf.node ?? (first === undefined || isReturnStatement(first) ? undefined : first);
  if (form === undefined) return;
  const element = form.leaf.element;
  const split = element === undefined ? undefined : placeOf(work, fn)?.split.get(openingOf(element).getStart());
  if (split !== undefined && form.apart !== undefined) component.split = { when: split.when, own: form.apart };
  component.chosen = leaves.length > 1 || form.picks.length > 0 || component.split !== undefined;
  for (const { leaf } of rooted) if (leaf !== form.leaf) work.hidden.add(leaf.node);
  work.needs.set(fn, propsNeeded(fn, form.leaf.node));
  if (component.chosen) component.bare = leaves.filter(({ element }) => element === undefined).map(({ node, guard }) => ({ range: rangeOf(node), guard, empty: isReturnStatement(node) }));
  if (component.chosen) component.unseen = rooted.filter((one) => one.leaf !== form.leaf && isUnseen(one, values)).map(({ leaf, tags, tested }) => ({ range: rangeOf(leaf.node), tags: tags.filter((tag) => isUnseen({ tags: [tag], tested }, values)) }));
  const facts = new Map<string, ComponentFact>();
  const openingsOf = (tag: string): JsxTagged[] => jsxOpenings(fn).filter((opening) => jsxTagName(opening) === tag && !isInnerName(opening));
  for (const { tag, value } of form.picks) {
    if ("none" in value) {
      for (const opening of openingsOf(tag)) work.hidden.add(isJsxSelfClosingElement(opening) ? opening : opening.parent);
      component.picks.push({ tag, key: "", test: value.none });
      continue;
    }
    if ("fact" in value) facts.set(tag, value.fact);
    const maker = "fact" in value ? openingsOf(tag).find((opening) => calledTags.has(opening)) : undefined;
    const [prop, ...others] = maker === undefined ? [] : heldBy(work.input.tree, maker.tagName, true).props;
    if ("fact" in value && prop !== undefined && others.length === 0) work.makers.set(fn, (work.makers.get(fn) ?? new Map<string, string>()).set(prop, `${value.fact.file}\n${value.fact.name}`));
    component.picks.push({ tag, key: "fact" in value ? `${siteFile(work, value.fact)}#${value.fact.name}` : value.element });
    const names = "fact" in value ? undefined : [value.element];
    const at = new Set(openingsOf(tag).map((opening) => opening.getStart()));
    work.tags = work.tags.map((use) => (at.has(use.opening) ? { ...use, names } : use));
  }
  component.facts = facts;
  component.variant = variantOf(work, component, form);
  nameElements(work, component, form.leaf.node);
  if (isPartlyFixed(work, fn)) component.rowless = readsFixed(work, fn);
}

// Whether the text of the component itself gives the tag this value, or none.
function isOwnValue(work: Work, opening: JsxTagged | undefined, value: Form<unknown, { element: string } | { fact: ComponentFact }>["picks"][number]["value"]): boolean {
  if (opening === undefined) return false;
  const { components, elements } = heldBy(work.input.tree, opening.tagName, calledTags.has(opening));
  if ("none" in value) return components.length + elements.length === 0;
  if (components.length + elements.length !== 1) return false;
  if ("element" in value) return elements[0] === value.element;
  const [own] = components;
  if (own === undefined) return false;
  if ("local" in own) return value.fact.file === work.input.file && value.fact.name === own.local;
  const fact = work.input.facts?.get(own.specifier)?.get(own.name);
  return fact?.kind === "component" && fact.file === value.fact.file && fact.name === value.fact.name;
}

function variantOf(work: Work, component: ComponentWork, { leaf, picks, apart, place }: Form<RootLeaf, { element: string } | { fact: ComponentFact }>): string {
  const openings = jsxOpenings(leaf.node);
  const isOwn = picks.every(({ tag, value }) => isOwnValue(work, openings.find((opening) => jsxTagName(opening) === tag && !isInnerName(opening)), value));
  if (place === 0 && apart !== true && isOwn) return "";
  return JSON.stringify([place, apart === true, ...component.picks.map(({ tag, key }) => [tag, key])]);
}

// A tag whose type allows a component too, and that no use gives one.
function nameElements(work: Work, component: ComponentWork, leaf: Node): void {
  const values = work.input.tags?.get(functionNameOf(component.fn) ?? "default")?.tags;
  for (const opening of jsxOpenings(leaf)) {
    if (isInnerName(opening)) continue;
    const names = (values?.get(jsxTagName(opening)) ?? []).flatMap((value) => ("element" in value ? [value.element] : []));
    if (names.length === 0 || names.length !== values?.get(jsxTagName(opening))?.length) continue;
    const at = opening.getStart();
    if (work.tags.find((use) => use.opening === at)?.names !== undefined || isFailedTag(work, opening)) continue;
    work.tags = work.tags.map((use) => (use.opening === at ? { ...use, names: [...names].sort() } : use));
    checkMembers(work, opening);
  }
}

// A result that is the name of an element: the mark of the instance has no place in the constant.
function keptElement(fn: ComponentFunction): Node | undefined {
  return rootLeaves(fn).map(({ node }) => unwrapAll(node)).find((node) => {
    const held = isIdentifier(node) ? declarationAround(node) : undefined;
    return held !== undefined && isVariableDeclaration(held) && held.initializer !== undefined && isJsxElementLike(unwrapAll(held.initializer));
  });
}

function reportRoot(work: Work, at: Node, name: string): void {
  const node = unwrapAll(at);
  const choice = isCallExpression(node) && node.arguments.length === 1 ? unwrapAll(node.expression) : undefined;
  const held = isIdentifier(node) ? declarationAround(node) : undefined;
  const made = held !== undefined && isVariableDeclaration(held) && held.initializer !== undefined ? unwrapAll(held.initializer) : undefined;
  if (made !== undefined && (isJsxElement(made) || isJsxSelfClosingElement(made))) reportAt(work, ss1001, at, name, isJsxElement(made) ? `<${jsxTagName(openingOf(made))} …>…</${jsxTagName(openingOf(made))}>` : made.getText(), "name");
  else if (choice !== undefined && sidesOf(choice).length > 0) reportAt(work, ss1001, at, name, choice.getText(), "choice");
  else reportAt(work, ss1001, at, name);
}

function checkRoot(work: Work, component: ComponentWork): void {
  const { fn, syntax } = component;
  if (syntax.returns.length > 1) return;
  const kept = component.chosen ? keptElement(fn) : undefined;
  if (kept !== undefined) {
    reportRoot(work, kept, component.name);
    return;
  }
  const { returned } = syntax;
  const tagged = work.input.part === undefined && returned !== undefined && (isJsxElement(returned) || isJsxSelfClosingElement(returned)) ? openingOf(returned) : undefined;
  const opening = tagged === undefined || isHostTag(tagged) ? undefined : tagged;
  const provides = opening !== undefined && providedContext(opening) !== undefined;
  syntax.rootElement = provides ? providedElement(opening) : syntax.returned === undefined ? undefined : hostElementOf(work, syntax.returned);
  if (syntax.rootElement !== undefined) {
    const root = syntax.rootElement;
    const [tag] = hostNames(work.tags, isJsxElement(root) ? root.openingElement : root) ?? [];
    component.root = rangeOf(root);
    component.rootHtml = !foreignElements.has(tag ?? "");
    return;
  }
  if (provides) {
    setRootless(component, opening);
    return;
  }
  if (opening !== undefined && !headImportNames(work.input.tree).has(jsxTagName(opening))) {
    checkCore(work, component, opening);
    return;
  }
  if (opening !== undefined && isFailedTag(work, opening)) return;
  const at = syntax.returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn);
  reportRoot(work, at, component.name);
  if (syntax.returned !== undefined && !isJsxElementLike(syntax.returned)) syntax.failed.add(syntax.returned);
}

function setRootless(component: ComponentWork, opening: JsxTagged): void {
  component.syntax.rootElement = (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
  component.root = rangeOf(component.syntax.rootElement);
  component.rootless = true;
}

// The component keeps the element of the one it returns as its root, which holds for the rules on what stands inside it.
function checkCore(work: Work, component: ComponentWork, opening: JsxTagged): void {
  const fact = factOf(work, opening);
  const tag = jsxTagName(opening);
  if (fact === undefined && work.input.tags?.get(functionNameOf(component.fn) ?? "default")?.tags.get(tag)?.length === 0) {
    // No use gives the tag a value, so there is nothing to start: the build says so where it finds one after all.
    component.live = false;
    component.root = rangeOf(isJsxSelfClosingElement(opening) ? opening : opening.parent);
    component.picks.push({ tag, key: "" });
    return;
  }
  if (fact === undefined || fact.liveness === "unknown") {
    if (isFailedTag(work, opening)) return;
    reportAt(work, ss1001, opening, component.name, tag, calledTags.has(opening));
    work.failed.tags.add(opening.getStart());
    return;
  }
  const place = placeOf(work, component.fn);
  const isThrough = place?.through.includes(opening.getStart()) === true;
  const split = component.split?.own === true ? place?.split.get(opening.getStart()) : undefined;
  if (isThrough || split !== undefined || place?.apart.includes(opening.getStart()) === true) {
    setRootless(component, opening);
    component.syntax.apart = split?.apart ?? !isThrough;
    return;
  }
  const load = findJsxAttribute(opening, "load");
  if (load !== undefined) {
    reportForm(
      work,
      load,
      `The \`load\` attribute on \`<${tag}>\`, which starts with the live component that returns it,`,
      `\`${component.name}\` and \`<${tag}>\` share one element, so they start together.`,
      `Take \`load\` off \`<${tag}>\` and write it where \`${component.name}\` is used: \`<${component.name} ${load.getText()} />\`.`,
    );
  }
  component.syntax.rootElement = (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
  component.root = rangeOf(component.syntax.rootElement);
  component.core = { tag, file: siteFile(work, fact), name: fact.name, live: fact.liveness === "live", forms: fact.forms ?? 1, again: fact.again };
}

function contextsBeside(work: Work, fn: ComponentFunction, prop: string): string[] {
  const keys = placeOf(work, fn)?.calledWith.find(([name]) => name === prop)?.[1] ?? [];
  return keys.length === 0 ? [] : [...work.shared].flatMap(([name, fact]) => (fact.kind === "context" && fact.moves?.followed === true && keys.includes(`${resolve(work.input.root, fact.file)}\n${fact.name}`) ? [name] : []));
}

export function findComponents(work: Work): void {
  const { tree, pageModule, part } = work.input;
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule })) return undefined;
    const isOwnLive = part === undefined && isLive(work, node);
    const isLink = part === undefined && !isOwnLive && placeOf(work, node)?.linked === true;
    const component: ComponentWork = {
      name: functionNameOf(node) ?? "default",
      exportName: exportNameOf(node),
      fn: node,
      live: part === undefined ? isOwnLive || isLink : (functionNameOf(node) ?? "default") === part,
      link: isLink,
      id: "",
      island: "never",
      dev: part === undefined && (work.input.dev ?? false),
      removable: part === undefined && (work.input.dev ?? false),
      nested: false,
      hosts: false,
      mayHold: false,
      root: { start: 0, end: 0 },
      rootHtml: true,
      states: [],
      derived: [],
      loopConstants: [],
      clientFunctions: [],
      elements: [],
      conditionals: [],
      projections: [],
      lists: [],
      bindings: [],
      handlers: [],
      captures: [],
      assignments: [],
      runs: [],
      waits: [],
      refs: [],
      resources: [],
      effects: [],
      clients: [],
      controls: { reads: [], written: 0, meets: [], wakes: [], shown: [] },
      first: 0,
      flush: { blocks: [], reentrant: false },
      receives: [],
      unmixed: [],
      withheld: [],
      takes: [],
      unforced: placeOf(work, node)?.asked.filter((prop) => placeOf(work, node)?.always.includes(prop) === false).map((prop) => ({ prop, beside: contextsBeside(work, node, prop) })) ?? [],
      built: [],
      gives: [],
      passive: false,
      holding: false,
      core: undefined,
      rootless: false,
      again: part === undefined && placeOf(work, node)?.again === true,
      inner: part === undefined && placeOf(work, node)?.inner === true,
      late: part === undefined && placeOf(work, node)?.late === true,
      unfed: part === undefined && placeOf(work, node)?.unfed === true,
      away: part === undefined && placeOf(work, node)?.away === true,
      deep: part === undefined && placeOf(work, node)?.deep === true,
      holds: part === undefined && placeOf(work, node)?.holds === true,
      hideable: part === undefined ? placeOf(work, node)?.hideable === true : work.input.hideable === true,
      filled: (part === undefined ? placeOf(work, node)?.filled : work.input.filled) !== false,
      heard: (part === undefined ? placeOf(work, node)?.heard : work.input.heard) ?? { met: true, values: [], brings: true, hard: true },
      form: 0,
      variant: "",
      forms: 1,
      picks: [],
      facts: new Map(),
      split: undefined,
      chosen: false,
      idle: false,
      bare: [],
      unseen: [],
      place: part === undefined ? placeOf(work, node) : undefined,
      ends: false,
      starts: [],
      fed: [],
      mixed: false,
      inRows: false,
      row: part !== undefined,
      reflects: reflectedBy(work, node),
      channels: [],
      syntax: emptySyntax(calledProps(work.input.tree, node)),
    };
    work.components.push(component);
    return undefined;
  });
  // A root asks how many forms the component it returns has, which may stand further down.
  for (const component of liveComponents(work)) chooseForm(work, component);
  for (const component of liveComponents(work)) checkRoot(work, component);
}

const liveRunes: ReadonlySet<string | undefined> = new Set(["$state", "$effect", "$client", "$resource"]);

// A function that is named and written as a live component and returns no element is one with no root.
const builtRunes: ReadonlySet<string | undefined> = new Set(["$use", "$id", "$ref", "$derived"]);

export function findHeadless(work: Work): void {
  const found = new Set<Node>();
  for (const runes of [liveRunes, builtRunes]) walk(work.input.tree, (node) => {
    if (!runes.has(runeOf(node)) || work.components.some(({ fn }) => contains(fn, node))) return undefined;
    let fn: Node | undefined = node.parent;
    while (fn !== undefined && !(isFunctionDeclaration(fn) || isArrowFunction(fn) || isFunctionExpression(fn))) fn = fn.parent;
    if (fn === undefined || found.has(fn) || isInFailedCall(work, fn)) return undefined;
    const name = functionNameOf(fn) ?? "";
    const isPage = work.input.pageModule === true && exportNameOf(fn) === "default";
    if (!/^[A-Z]/.test(name) && !isPage) return undefined;
    found.add(fn);
    const returned = isBlock(fn.body as Node) ? returnsOf(fn)[0]?.expression : fn.body;
    if (runes === builtRunes) {
      const value = returned === undefined ? undefined : unwrapAll(returned);
      const isNothing = value === undefined || literalText(value) === "null" || literalText(value) === "undefined";
      reportForm(
        work,
        returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn),
        `A component that holds no JSX, \`${name || "default"}\`, and calls \`${runeOf(node)}\``,
        "The compiler tells a component from any other function by its name and the JSX in it, and gives only a component what the rune needs.",
        isNothing ? "Return an empty fragment: `return <></>;`." : `Return the value in a fragment: \`return <>{${value.getText()}}</>;\`. If it is no component, call the rune in the component and give this function what it returns.`,
      );
      work.failed.calls.push(fn);
      return undefined;
    }
    work.failed.calls.push(fn);
    reportRoot(work, returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn), name || "default");
    return undefined;
  });
}

// A component calls a function that it is given for an element, and this one returns a text.
export function checkReturned(work: Work): void {
  const { session, tree } = work.input;
  const given = jsxOpenings(tree).flatMap((opening) => {
    const fact = isHostTag(opening) ? undefined : factOf(work, opening);
    if (fact?.makes === undefined || fact.liveness !== "live") return [];
    const { makes, name } = fact;
    return makes.flatMap((prop) => {
      const attribute = findJsxAttribute(opening, prop);
      const [child, second] = prop === "children" && isJsxElement(opening.parent) ? significant(opening.parent.children) : [];
      const between = child !== undefined && second === undefined && isJsxExpression(child.node) ? child.node.expression : undefined;
      const value = attribute === undefined ? between : attributeValue(attribute);
      return value === undefined ? [] : [{ value: unwrap(value), prop, name }];
    });
  });
  if (given.length === 0) return;
  const returned = session.returned(given.map(({ value }) => value));
  const isText = (type: Type): boolean => (type.isUnionType() ? (session.unionMembers(type) ?? []).every(isText) : (type.flags & textLike) !== 0);
  given.forEach(({ value, prop, name }, at) => {
    const type = returned[at];
    if (type !== undefined && isText(type)) reportAt(work, ss1001, value, name, prop, "text");
  });
}

function placedNodes(work: Work, component: ComponentWork): Node[] {
  const found: Node[] = [];
  ownNodes(component.fn, (node) => {
    if (!isJsxExpression(node) || node.expression === undefined || isLiteralInitialiser(unwrap(node.expression))) return undefined;
    const { parent } = node;
    if (!isJsxAttribute(parent) || !isHostElement(work.tags, parent.parent.parent as JsxTagged)) found.push(node.expression);
    return undefined;
  });
  return found;
}

export const renderedNodes = (work: Work, component: ComponentWork): Node[] => placedNodes(work, component).filter((node) => !holdsJsx(node));

// The type of the object does not tell: one with more entries than it names is assignable to it.
function mayGiveChildren(work: Work, opening: JsxTagged): boolean {
  const names = hostNames(work.tags, opening) ?? [];
  const { parent } = opening;
  const isEmpty = !isJsxElement(parent) || parent.openingElement !== opening || significant(parent.children).length === 0;
  return isEmpty && names.some((name) => !voidElements.has(name) && !rawTextElements.has(name));
}

export function setNested(work: Work, props: ReadonlyMap<ComponentWork, Type>, rendered: ReadonlyMap<ComponentWork, readonly Type[]>): void {
  for (const component of work.components) {
    if (!component.live) continue;
    const others: JsxTagged[] = [];
    let takesChildren = false;
    let takesUse = false;
    ownNodes(component.fn, (node) => {
      if (isJsxSpreadAttribute(node) || (isJsxAttribute(node) && jsxAttributeName(node) === "use")) takesUse = true;
      if (isJsxSpreadAttribute(node)) takesChildren ||= mayGiveChildren(work, node.parent.parent as JsxTagged);
      if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostElement(work.tags, node)) others.push(node);
      return undefined;
    });
    const type = props.get(component);
    const given = takesChildren || (type !== undefined && work.input.queries.holdsHtml(type)) || rendered.get(component)?.some((found) => work.input.queries.rendersHtml(found)) === true;
    component.mayHold = takesUse || others.length > 0 || mayGive(work, component.fn) || placedNodes(work, component).length > 0;
    component.hosts = given || others.length > 0;
    component.nested = component.rootless || component.deep || given || others.some((opening) => factOf(work, opening)?.leaf !== true) || (others.length > 0 && mayGive(work, component.fn));
  }
}
