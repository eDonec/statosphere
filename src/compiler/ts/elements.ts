import {
  isExportDeclaration,
  isExportSpecifier,
  isImportDeclaration,
  isImportSpecifier,
  isNamedExports,
  isNamespaceImport,
  isBinaryExpression,
  isBindingElement,
  isCallExpression,
  isIfStatement,
  isJsxClosingElement,
  isJsxOpeningElement,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isTypeOfExpression,
  isConditionalExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isObjectBindingPattern,
  isParameterDeclaration,
  isStringLiteral,
  type JsxAttribute,
  type JsxElement,
  type JsxSelfClosingElement,
  type Node,
  type SourceFile,
  SyntaxKind,
} from "typescript/ast";
import { type Loose, make, replace, setParent } from "./calls.ts";
import {
  edited,
  attributeValue,
  declarationAround,
  elementTags,
  findJsxAttribute,
  groups,
  identifiersIn,
  importedAs,
  isHandlerName,
  isHostTag,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  moduleConstants,
  ownName,
  propAt,
  propsBase,
  renamings,
  restOf,
  significant,
  slotUses,
  spareAt,
  spares,
  isWrapper,
  unwrapAll,
} from "./nodes.ts";

export interface SlotProblem {
  node: Node;
  what: string;
  why: string;
  fix: string;
}

type Element = JsxElement | JsxSelfClosingElement;

const slotProblems = new WeakMap<SourceFile, SlotProblem[]>();
const givenProblems = new WeakMap<SourceFile, SlotProblem[]>();

export const problemsOf = (tree: SourceFile): readonly SlotProblem[] => [...(slotProblems.get(tree) ?? []), ...(givenProblems.get(tree) ?? [])];

const isElement = (node: Node): node is Element => isJsxElement(node) || isJsxSelfClosingElement(node);

const openingOf = (node: Element): JsxTagged => (isJsxElement(node) ? node.openingElement : node);

const named = (text: string, at: Node): Node => make(SyntaxKind.Identifier, at, { text, getText: () => text }, []);

function attribute(name: string, at: Node, initializer: Node | undefined): Node {
  const id = named(name, at);
  const made = make(SyntaxKind.JsxAttribute, at, { name: id, initializer }, initializer === undefined ? [] : [initializer]);
  setParent(id, made);
  return made;
}

const spreadOf = (expression: Node, at: Node): Node => make(SyntaxKind.JsxSpreadAttribute, at, { expression }, [expression]);

const isModuleName = (id: Node): boolean => isIdentifier(id) && declarationAround(id) === undefined;

// Puts the tag of a default element in its place, which keeps its attributes for the build.
function useTag(element: Element, problems: SlotProblem[]): Node {
  const opening = openingOf(element);
  const { tagName } = opening;
  const attributes = opening.attributes.properties;
  const moved = (node: Node, what: string): void => {
    problems.push({
      node,
      what: `${what} on the element that \`<Slot>\` writes where it is given none`,
      why: "That element is made in the build, and the browser follows what stands on `<Slot>` itself.",
      fix: "Write it on `<Slot>`, which has it with a given element too.",
    });
  };
  for (const one of attributes) {
    const value = isJsxAttribute(one) ? attributeValue(one) : one.expression;
    const name = isJsxAttribute(one) ? jsxAttributeName(one) : "";
    if (isHandlerName(name)) moved(one, `The handler \`${name}\``);
    else if (["load", "use", "ref"].includes(name)) moved(one, `\`${name}\``);
    else if (value !== undefined && !(isStringLiteral(value) && isJsxAttribute(one)) && !identifiersIn(value).every(isModuleName)) moved(one, `\`${one.getText()}\`, which reads a name of the component,`);
  }
  if (isJsxElement(element) && significant(element.children).length > 0) moved(element, "Children");
  elementTags.set(tagName, { whole: element, attributes });
  replace(element, tagName);
  return tagName;
}

// What the element after `??` has comes to the component as what a given one has does. Returns what takes that back.
function keepSpare(prop: Node, attributes: readonly Node[]): () => void {
  const of = restOf(prop)?.of;
  const name = propAt(prop);
  if (of === undefined || name === undefined) return () => undefined;
  const known = spares.get(of) ?? new Map<string, readonly Node[][]>();
  const before = known.get(name);
  spares.set(of, known.set(name, [...(before ?? []), [...attributes]]));
  return () => (before === undefined ? known.delete(name) : known.set(name, before));
}

const example = 'of={render ?? <button type="button" />}';

// The element that the parameter gives a prop that is not given.
function spareOf(prop: Node): Element | undefined {
  const parameter = isIdentifier(prop) ? declarationAround(prop) : undefined;
  const pattern = parameter !== undefined && isParameterDeclaration(parameter) ? parameter.name : undefined;
  const entry = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements.find(({ name }) => name !== undefined && isIdentifier(name) && name.text === prop.getText()) : undefined;
  const spare = entry !== undefined && isBindingElement(entry) && entry.initializer !== undefined ? unwrapAll(entry.initializer) : undefined;
  return spare !== undefined && isElement(spare) ? spare : undefined;
}

function readOf(given: Node, problems: SlotProblem[]): { value: Node; prop: Node | undefined; spare?: Element | undefined } | undefined {
  const node = unwrapAll(given);
  if (isElement(node)) return { value: useTag(node, problems), prop: undefined };
  if (propAt(node) !== undefined) {
    const spare = spareOf(node);
    if (spare === undefined) return { value: given, prop: node };
    const { properties } = openingOf(spare).attributes;
    keepSpare(node, properties);
    useTag(spare, problems);
    return { value: given, prop: node, spare };
  }
  if (isBinaryExpression(node) && [SyntaxKind.QuestionQuestionToken, SyntaxKind.BarBarToken].includes(node.operatorToken.kind)) {
    const right = unwrapAll(node.right);
    const left = unwrapAll(node.left);
    if (propAt(left) !== undefined) {
      if (!isElement(right)) return { value: given, prop: left };
      const { properties } = openingOf(right).attributes;
      keepSpare(left, properties);
      useTag(right, problems);
      return { value: given, prop: left, spare: right };
    }
  }
  const what = isConditionalExpression(node)
    ? "A choice between elements in the `of` of `<Slot>`"
    : isJsxFragment(node)
      ? "A fragment in the `of` of `<Slot>`"
      : `\`${node.getText()}\` in the \`of\` of \`<Slot>\``;
  problems.push({
    node,
    what,
    why: "`of` takes one element: a prop that holds it, with an element after `??` for where the prop is not given.",
    fix: isConditionalExpression(node)
      ? `Return one \`<Slot>\` for each: \`return ${node.condition.getText()} ? <Slot of={${node.whenTrue.getText()}} …>…</Slot> : <Slot of={${node.whenFalse.getText()}} …>…</Slot>;\`.`
      : `Write \`${example}\`, where \`render\` is a prop of the component.`,
  });
  return undefined;
}

// Whether a name is only asked for, handed on as an attribute or used as a tag, none of which writes it into the page.
function isHandled(name: Node): boolean {
  let node = name;
  for (let { parent } = node; ; parent = node.parent) {
    if (groups.has(node) || isJsxAttribute(parent.parent ?? parent) || isJsxOpeningElement(parent) || isJsxSelfClosingElement(parent) || isJsxClosingElement(parent) || isPrefixUnaryExpression(parent) || isTypeOfExpression(parent)) return true;
    if (isConditionalExpression(parent) && parent.condition === node) return true;
    if (isIfStatement(parent) && parent.expression === node) return true;
    if (isCallExpression(parent)) return parent.expression === node || parent.expression.getText() === "Boolean";
    if (isBinaryExpression(parent)) {
      const { kind } = parent.operatorToken;
      if (equalities.has(kind) || (kind === SyntaxKind.AmpersandAmpersandToken && parent.left === node)) return true;
    }
    else if (!isWrapper(parent) && !isConditionalExpression(parent)) return false;
    node = parent;
  }
}

function misplaced(fn: Node, prop: string): SlotProblem[] {
  return identifiersIn(fn).flatMap((id): SlotProblem[] => {
    const read = isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id;
    if (propAt(read) !== prop || isBindingElement(read.parent) || isHandled(read)) return [];
    return [{
      node: read,
      what: `\`${prop}\` placed as markup in a component that gives it to \`<Slot>\`,`,
      why: "`<Slot>` adds to the element, and in this second place it would lack what is added.",
      fix: `Write \`${prop}\` only in \`of\`, and what this place is to show as a prop of its own.`,
    }];
  });
}

const equalities: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken]);

// `Slot` is known by its import, so it goes by no other way.
function handedOn(tree: SourceFile): SlotProblem[] {
  const problem = (node: Node, what: string): SlotProblem => ({
    node,
    what,
    why: "`<Slot>` is compiled where it is written, and the compiler knows it by its import from `statosphere`.",
    fix: 'Write `import { Slot } from "statosphere";` in the module that writes `<Slot>`.',
  });
  const locals = tree.statements.flatMap((statement): { name: string; whole: boolean }[] => {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== "statosphere") return [];
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined) return [];
    if (isNamespaceImport(bindings)) return [{ name: bindings.name.text, whole: true }];
    return bindings.elements.flatMap(({ name, propertyName }) => ((propertyName ?? name).text === "Slot" ? [{ name: name.text, whole: false }] : []));
  });
  const exported = tree.statements.flatMap((statement): SlotProblem[] => {
    if (!isExportDeclaration(statement) || statement.isTypeOnly || statement.exportClause === undefined || !isNamedExports(statement.exportClause)) return [];
    const { moduleSpecifier } = statement;
    if (moduleSpecifier !== undefined && (!isStringLiteral(moduleSpecifier) || moduleSpecifier.text !== "statosphere")) return [];
    return statement.exportClause.elements.flatMap((one) => {
      const local = (one.propertyName ?? one.name).text;
      const isSlot = moduleSpecifier === undefined ? locals.some(({ name, whole }) => !whole && name === local) : local === "Slot";
      return isSlot ? [problem(one, "`Slot`, exported by a module of the site,")] : [];
    });
  });
  const isLocal = (id: Node, whole: boolean): boolean => isModuleName(id) && locals.some((local) => local.whole === whole && local.name === id.getText());
  const used = identifiersIn(tree).flatMap((id): SlotProblem[] => {
    const { parent } = id;
    if (isPropertyAccessExpression(parent) && parent.expression === id && parent.name.text === "Slot" && !isJsxClosingElement(parent.parent) && isLocal(id, true)) return [problem(parent, `\`${parent.getText()}\``)];
    if (isJsxOpeningElement(parent) || isJsxSelfClosingElement(parent) || isJsxClosingElement(parent) || isImportSpecifier(parent) || isExportSpecifier(parent) || !isLocal(id, false)) return [];
    return [problem(id, "`Slot` used as a value")];
  });
  return [...exported, ...used];
}

// `<Slot of={render} title="a">` is `<render title="a" {...what the given element has}>` for every stage.
export function showSlots(tree: SourceFile): void {
  if (!/\bSlot\b/.test(tree.text) || !/["']statosphere["']/.test(tree.text)) return;
  const problems: SlotProblem[] = [];
  slotProblems.set(tree, problems);
  const labels = new Map<Node, Map<string, string>>();
  // Two of one component have the same name for their tag only where they may write the same elements.
  const labelOf = (of: Node, name: string, text: string): string => {
    const known = labels.get(of) ?? new Map<string, string>();
    const short = `Slot of={${name}}`;
    const label = known.get(text) ?? ([...known.values()].includes(short) ? `Slot of={${text.replace(/\s+/g, " ")}}` : short);
    labels.set(of, known.set(text, label));
    return label;
  };
  problems.push(...handedOn(tree));
  for (const opening of jsxOpenings(tree)) {
    if (!isIdentifier(opening.tagName)) continue;
    const imported = importedAs(tree, opening.tagName.text);
    if (imported?.specifier !== "statosphere" || imported.name !== "Slot") continue;
    const of = findJsxAttribute(opening, "of");
    const given = of === undefined ? undefined : attributeValue(of);
    if (of === undefined || given === undefined) {
      problems.push({ node: opening, what: "`<Slot>` without `of`", why: "It writes the element that `of` holds.", fix: `Write \`<Slot ${example}>\`, where \`render\` is a prop of the component.` });
      continue;
    }
    const text = given.getText();
    const found = readOf(given, problems);
    if (found === undefined) continue;
    const { prop } = found;
    const name = prop === undefined ? undefined : propAt(prop);
    const base = prop === undefined ? undefined : restOf(prop);
    if (name !== undefined && base === undefined) {
      problems.push({
        node: prop as Node,
        what: `\`<Slot of={${name}}>\` in a component that does not take the rest of its props`,
        why: `What the element in \`${name}\` has of its own comes to the component beside \`${name}\`.`,
        fix: `Take the rest: \`({ ${name}, …, ...rest })\`, and write \`{...rest}\` on \`<Slot>\` where the element is to have it.`,
      });
      continue;
    }
    if (name !== undefined && base !== undefined) problems.push(...misplaced(base.of, name));
    const spread = spreadOf(found.value, of);
    const written = [...opening.attributes.properties.filter((one) => one !== of), spread];
    const attributes = make(SyntaxKind.JsxAttributes, opening.attributes, { properties: written }, written);
    const isWhole = isJsxSelfClosingElement(opening);
    const made = make(isWhole ? SyntaxKind.JsxSelfClosingElement : SyntaxKind.JsxOpeningElement, opening, { tagName: found.value, attributes }, [attributes]);
    if (found.spare !== undefined) spareAt.set(found.value, openingOf(found.spare).attributes.properties);
    slotUses.set(made, { label: name === undefined || base === undefined ? "Slot" : labelOf(base.of, name, text), value: found.value, prop: name, base: base?.name, spare: found.spare });
    if (base !== undefined && name !== undefined) groups.set(found.value, { name: base.name, except: [], of: base.of, rename: { from: name } });
    if (isWhole) {
      replace(opening, made);
      continue;
    }
    const element = opening.parent as JsxElement;
    replace(element, make(SyntaxKind.JsxElement, element, { openingElement: made, children: element.children, closingElement: element.closingElement }, [made, ...element.children]));
  }
}

// A use whose prop reaches a `<Slot>`, by where its opening starts.
export interface GivenPlace {
  at: number;
  prop: string;
}

const undos = new WeakMap<SourceFile, (() => void)[]>();
const shown = new WeakMap<SourceFile, readonly GivenPlace[]>();

function setProperties(attributes: Node, properties: readonly Node[]): () => void {
  const fields = attributes as unknown as Loose;
  const before = fields.properties as readonly Node[];
  const visit = attributes.forEachChild;
  Object.defineProperty(attributes, "properties", { value: properties, configurable: true });
  Object.defineProperty(attributes, "forEachChild", {
    configurable: true,
    value: (each: (child: Node) => unknown): unknown => {
      for (const child of properties) {
        const found = each(child);
        if (found) return found;
      }
      return undefined;
    },
  });
  for (const child of properties) setParent(child, attributes);
  edited(attributes);
  return () => {
    edited(attributes);
    Object.defineProperty(attributes, "properties", { value: before, configurable: true });
    Object.defineProperty(attributes, "forEachChild", { value: visit, configurable: true });
  };
}

export const holdsMarkup = (given: Node): boolean => {
  const node = unwrapAll(given);
  if (isConditionalExpression(node)) return holdsMarkup(node.whenTrue) || holdsMarkup(node.whenFalse);
  if (isBinaryExpression(node)) return holdsMarkup(node.right);
  return isElement(node) || isJsxFragment(node);
};

// `render={<Button size="sm" />}` is `render={Button} size/render="sm"` for every stage.
function giveElement(tree: SourceFile, opening: JsxTagged, attributeGiven: JsxAttribute, undo: (() => void)[], problems: SlotProblem[]): void {
  const prop = jsxAttributeName(attributeGiven);
  const given = attributeValue(attributeGiven);
  if (given === undefined) return;
  const node = isIdentifier(unwrapAll(given)) ? (constantOf(tree, unwrapAll(given)) ?? given) : unwrapAll(given);
  if (!isElement(node) || node !== unwrapAll(given)) {
    if (!holdsMarkup(node)) return;
    const isChoice = isConditionalExpression(node) || isBinaryExpression(node);
    problems.push({
      node: given,
      what: `${isJsxFragment(node) ? "A fragment" : isChoice ? "A choice of elements" : `\`${given.getText()}\`, a name for an element,`} given as \`${prop}\` to \`<${jsxTagName(opening)}>\`, which adds to the element,`,
      why: `The compiler reads the tag and the attributes of that element where it is given.`,
      fix: isChoice && isConditionalExpression(node) ? `Choose around the component: \`${node.condition.getText()} ? <${jsxTagName(opening)} ${prop}={${node.whenTrue.getText()}} … /> : <${jsxTagName(opening)} ${prop}={${node.whenFalse.getText()}} … />\`.` : `Write one element in its place: \`${prop}={<a href="/x" />}\`.`,
    });
    // Without the element, what it reads is not reported a second time in other words.
    undo.push(setProperties(opening.attributes, opening.attributes.properties.filter((one) => one !== attributeGiven)));
    return;
  }
  const inner = openingOf(node);
  const { tagName } = inner;
  const own: Node[] = [];
  for (const one of inner.attributes.properties) {
    if (isJsxSpreadAttribute(one)) {
      const { expression } = one;
      const base = propsBase(expression);
      if (base !== undefined) {
        const before = groups.get(expression);
        groups.set(expression, { ...base, rename: { ...(base.rename?.from !== undefined && { from: base.rename.from }), to: base.rename?.to === undefined ? prop : ownName(base.rename.to, prop) } });
        undo.push(() => (before === undefined ? groups.delete(expression) : groups.set(expression, before)));
      } else {
        const before = renamings.get(expression);
        renamings.set(expression, { to: before?.to === undefined ? prop : ownName(before.to, prop) });
        undo.push(() => (before === undefined ? renamings.delete(expression) : renamings.set(expression, before)));
      }
      own.push(spreadOf(expression, one));
      undo.push(() => setParent(expression, one));
      continue;
    }
    const name = jsxAttributeName(one);
    if (name === "load") {
      problems.push({
        node: one,
        what: `\`load\` on the element given as \`${prop}\` to \`<${jsxTagName(opening)}>\``,
        why: `\`<${jsxTagName(opening)}>\` and the element start together.`,
        fix: `Write it on the component: \`<${jsxTagName(opening)} ${one.getText()} …>\`.`,
      });
      continue;
    }
    const { initializer } = one;
    own.push(attribute(ownName(name, prop), one, initializer));
    if (initializer !== undefined) undo.push(() => setParent(initializer, one));
  }
  const children = isJsxElement(node) ? node.children : undefined;
  if (children !== undefined && significant(children).length > 0) {
    const fragment = make(SyntaxKind.JsxFragment, node, { children }, [...children]);
    own.push(attribute(ownName("children", prop), node, make(SyntaxKind.JsxExpression, node, { expression: fragment }, [fragment])));
    undo.push(() => {
      for (const child of children) setParent(child, node);
    });
  }
  elementTags.set(tagName, { whole: node, attributes: [], given: true });
  replace(given, tagName);
  undo.push(() => {
    replace(tagName, given);
    setParent(tagName, inner);
    elementTags.delete(tagName);
  });
  const before = opening.attributes.properties;
  const at = before.indexOf(attributeGiven);
  undo.push(setProperties(opening.attributes, [...before.slice(0, at + 1), ...own, ...before.slice(at + 1)]));
}

const constantOf = (tree: SourceFile, id: Node): Node | undefined => {
  if (!isIdentifier(id)) return undefined;
  const declaration = declarationAround(id);
  const value = declaration === undefined ? moduleConstants(tree).find(({ name }) => name === id.text)?.value : "initializer" in declaration ? (declaration.initializer as Node | undefined) : undefined;
  return value === undefined || (declaration !== undefined && isParameterDeclaration(declaration)) ? undefined : unwrapAll(value);
};

// Hands on what a given element has of its own, where a component passes the prop that holds it and no spread that holds the rest.
function handOn(opening: JsxTagged, attributeGiven: JsxAttribute, undo: (() => void)[], problems: SlotProblem[]): void {
  const to = jsxAttributeName(attributeGiven);
  const given = attributeValue(attributeGiven);
  const value = given === undefined ? undefined : unwrapAll(given);
  const source = value === undefined ? undefined : propAt(value) !== undefined ? value : isBinaryExpression(value) && propAt(value.left) !== undefined ? unwrapAll(value.left) : undefined;
  const prop = source === undefined ? undefined : propAt(source);
  if (source === undefined || prop === undefined) return;
  let kept: readonly Node[] | undefined;
  for (const spare of [value !== undefined && isBinaryExpression(value) ? unwrapAll(value.right) : undefined, spareOf(source)]) {
    if (spare === undefined || !isElement(spare)) continue;
    const { tagName, attributes } = openingOf(spare);
    kept = attributes.properties;
    undo.push(keepSpare(source, kept));
    useTag(spare, problems);
    undo.push(() => {
      replace(tagName, spare);
      setParent(tagName, openingOf(spare));
      elementTags.delete(tagName);
    });
  }
  const base = restOf(source);
  const properties = opening.attributes.properties;
  const keep = (spread: Node): void => {
    if (kept === undefined) return;
    spareAt.set(spread, kept);
    undo.push(() => spareAt.delete(spread));
  };
  const rest = to !== prop || base === undefined ? undefined : properties.filter(isJsxSpreadAttribute).find((one) => propsBase(one.expression)?.of === base.of);
  if (rest !== undefined) {
    keep(rest.expression);
    return;
  }
  if (base === undefined) {
    problems.push({
      node: source,
      what: `\`${prop}\`, passed to \`<${jsxTagName(opening)}>\` by a component that does not take the rest of its props,`,
      why: `What the element in \`${prop}\` has of its own comes to the component beside \`${prop}\`.`,
      fix: `Take the rest and hand it on: \`({ ${prop}, …, ...rest })\` and \`<${jsxTagName(opening)} ${attributeGiven.getText()} {...rest}>\`.`,
    });
    return;
  }
  const { parent } = source;
  groups.set(source, { name: base.name, except: [], of: base.of, rename: { from: prop, to } });
  keep(source);
  undo.push(() => {
    groups.delete(source);
    setParent(source, parent);
  });
  undo.push(setProperties(opening.attributes, [...properties, spreadOf(source, attributeGiven)]));
}

// Shows the elements that these uses give, in place of those that an earlier call showed.
export function showGiven(tree: SourceFile, places: readonly GivenPlace[]): void {
  if (shown.get(tree) === places || (places.length === 0 && !undos.has(tree))) return;
  shown.set(tree, places);
  for (const undo of (undos.get(tree) ?? []).reverse()) undo();
  undos.delete(tree);
  givenProblems.delete(tree);
  if (places.length === 0) return;
  const undo: (() => void)[] = [];
  const problems: SlotProblem[] = [];
  undos.set(tree, undo);
  givenProblems.set(tree, problems);
  const openings = jsxOpenings(tree).filter((opening) => !isHostTag(opening) && !slotUses.has(opening)).sort((one, other) => other.getStart() - one.getStart());
  for (const opening of openings) {
    for (const { prop } of places.filter(({ at }) => at === opening.getStart())) {
      const found = findJsxAttribute(opening, prop);
      if (found === undefined || (found.initializer !== undefined && !isJsxExpression(found.initializer))) continue;
      handOn(opening, found, undo, problems);
      giveElement(tree, opening, found, undo, problems);
    }
  }
}
