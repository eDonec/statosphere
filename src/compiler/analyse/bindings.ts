import { literalText } from "./parts.ts";
import ss1012 from "../diagnostics/ss1012.ts";
import ss1030 from "../diagnostics/ss1030.ts";
import { ariaProperties, booleanAttributes, isReserved, isMediaUrl, isUrlAttribute, reflectedProperties, scriptUrls } from "../html-tables.ts";
import { styleNamesMeet } from "../css-tables.ts";
import type { Type } from "../ts/queries.ts";
import {
  isOwnName,
  partsOf,
  ownName,
  slotUses,
  type Expression,
  headImportNames,
  identifiersIn,
  entryOf,
  isArrayLiteralExpression,
  isBinaryExpression,
  isConditionalExpression,
  isIdentifier,
  isArrowFunction,
  isFunctionExpression,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isLiteralInitialiser,
  isNoSubstitutionTemplateLiteral,
  isObjectLiteralExpression,
  isSourceFile,
  isStringLiteral,
  isTemplateExpression,
  type JsxAttribute,
  type JsxExpression,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  type ObjectLiteralExpression,
  SyntaxKind,
  significant,
  unwrap,
  unwrapAll,
  isCallExpression,
  isPropertyAccessExpression,
  propAt,
  walk,
  attributeValue,
  optionalPropAt,
} from "../ts/nodes.ts";
import { isFunctionLike } from "./components.ts";
import { factOf } from "./load.ts";
import { checkBranchPosition } from "./branches.ts";
import { checkJson, type Names } from "./captures.ts";
import { isHeldFunction, pushedName, readMask, readsRow } from "./classify.ts";
import { inputType, isControl, isOptional } from "./controls.ts";
import { placeInFlush } from "./flush.ts";
import { attempt, type BindingSyntax, type ComponentWork, type HostElement, rangeOf, refuse, reportAt, reportForm, retryOnce, rootedComponents, typesOf, type Work } from "./index.ts";
import { failedIn, readsFailed } from "./failed.ts";
import { checkListPosition, checkRowControl, isRowText } from "./lists.ts";
import { isHtml } from "./markers.ts";
import { listsIn } from "./rows.ts";
import type { Mix, Binding, BindingTarget, ClassEntry, Shape, StateVariable } from "./model.ts";
import { givenTo, isPassedOn, mixOf, ownOf, isCalled, isState, passedTo } from "./live-props.ts";
import { stateOf } from "./resource.ts";
import { holdBindings, refuseFileValue } from "./spreads.ts";
import { hostNames, isHostElement, oneAnswer } from "./tags.ts";

const unwrappable: ReadonlySet<string> = new Set(["option", "textarea", "title"]);

export function checkReserved(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
    const name = jsxAttributeName(node);
    if (!isReserved(name)) return undefined;
    reportAt(work, ss1012, node.name, name);
    return undefined;
  });
}

const cssName = (name: string): string =>
  name === "cssFloat" ? "float" : name.replace(/^(?:webkit|moz|ms)(?=[A-Z])/i, "-$&").replace(/(?!^)[A-Z]/g, "-$&").toLowerCase().replace("--", "-");

export function checkStyleNames(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || jsxAttributeName(node).toLowerCase() !== "style" || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
    const value = node.initializer !== undefined && isJsxExpression(node.initializer) && node.initializer.expression !== undefined ? unwrap(node.initializer.expression) : undefined;
    if (value === undefined || !isObjectLiteralExpression(value)) return undefined;
    for (const entry of value.properties) {
      const key = keyedValue(entry)?.key ?? "";
      if (!/^[A-Za-z]*[a-z][A-Z]/.test(key)) continue;
      reportForm(work, entry, `The style name \`${key}\``, "The names in `style` are those of CSS, and a browser ignores any other.", `Write \`"${cssName(key)}"\`: \`style={{ "${cssName(key)}": … }}\`.`);
    }
    return undefined;
  });
}

// The browser has the element and what it is given, and not the behaviour, so which one it is has to be of the build.
const givenToBehaviour = (value: Node): Node | undefined => {
  const call = unwrapAll(value);
  const [given, ...more] = isCallExpression(call) && isPropertyAccessExpression(call.expression) && call.expression.name.text === "with" && isIdentifier(call.expression.expression) ? call.arguments : [];
  return more.length === 0 ? given : undefined;
};

export function refuseBuildAttribute(work: Work, attribute: JsxAttribute, read?: { waiting?: StateVariable | undefined; prop?: string | undefined }): never {
  const name = jsxAttributeName(attribute);
  return refuse(
    work,
    attribute,
    `State read in the \`${name}\` attribute, which only the build evaluates,`,
    name === "key" ? "The build writes the key once, and it names the same component for as long as it exists." : name === "use" ? `A behaviour starts once, with the values the build gives it${read?.waiting === undefined ? "" : `, and \`${read.waiting.name}\` may have none there: its component may stand in a branch or a row that is shown later. The browser gives it then, and which behaviour starts has to be known before`}.` : "The build decides when a script starts, before there is any state.",
    name === "load"
      ? 'Write one of the literals, such as `load="visible"`. To show something later, put a condition around it: `{open && <Panel />}`.'
      : name === "use"
        ? read?.waiting !== undefined
          ? `Write the behaviour itself with the value inside, \`use={name.with({ … ${read.waiting.name} … })}\`, and let the behaviour do nothing for the values where it should not run.`
          : `${read?.prop === undefined ? "Give the behaviour values that do not change" : `Where the first value is enough, keep it, \`let first = $state(${read.prop});\`, and give \`first\` to the behaviour`}, or follow the state in \`$effect(() => { … })\` with a \`$ref\` to the element.`
        : "Take the key from a value of the build, such as `key={item.id}`.",
  );
}

function refuseClass(work: Work, node: Node): never {
  return refuse(
    work,
    node,
    "A `class` binding that is not a string or an array or object literal of class names",
    "The compiler writes one statement for each class name, so it has to see the names.",
    'Write a string, `class={open ? "menu open" : "menu"}`, or an object of conditions, `class={{ menu: true, open: count > 0 }}`. In an array each entry is a literal name or `test && "name"`.',
  );
}

function refuseStyle(work: Work, node: Node): never {
  return refuse(
    work,
    node,
    "A `style` binding that is not a string or an object literal of plain entries",
    "The compiler writes one statement for each property, so it has to see the names.",
    `Write the properties in place, \`style={{ width: \`\${size}px\`, "--gap": gap }}\`, with no spread, method or computed name, or give one string.`,
  );
}

function isClassArrayEntry(entry: Node): boolean {
  const inner = unwrap(entry);
  if (isStringLiteral(inner)) return true;
  if (isBinaryExpression(inner)) {
    return inner.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken && isStringLiteral(unwrap(inner.right));
  }
  return isConditionalExpression(inner) && isStringLiteral(unwrap(inner.whenTrue)) && isStringLiteral(unwrap(inner.whenFalse));
}

export function keyedValue(entry: Node): { key: string; value: Node } | undefined {
  const found = entryOf(entry);
  if (found === undefined || !(isIdentifier(found.name) || isStringLiteral(found.name))) return undefined;
  return { key: found.name.text, value: found.value };
}

function classEntries(work: Work, value: Node): ClassEntry[] | undefined {
  if (isArrayLiteralExpression(value)) {
    return value.elements.map((entry) => {
      if (!isClassArrayEntry(entry)) refuseClass(work, entry);
      return { name: undefined, value: rangeOf(entry) };
    });
  }
  if (!isObjectLiteralExpression(value)) return undefined;
  return value.properties.map((entry) => {
    const { key, value: given } = keyedValue(entry) ?? refuseClass(work, entry);
    return { name: key, value: rangeOf(given) };
  });
}

// The words of a class or a style that has to be one text, where they are written out.
function wordsOf(work: Work, name: string, value: Node): Binding["words"] {
  const inner = unwrap(value);
  if (partsOf(name)[0] === "class") {
    const entries = classEntries(work, inner);
    return entries && { style: false, entries };
  }
  if (!isObjectLiteralExpression(inner)) return undefined;
  return { style: true, entries: inner.properties.map((entry) => {
    const { key, value: given } = keyedValue(entry) ?? refuseStyle(work, entry);
    return { name: key, value: rangeOf(given) };
  }) };
}

function add(component: ComponentWork, nodes: Node[], found: BindingSyntax, target: BindingTarget, value: Node, mask: number, { called, mix, words }: { called?: true | string | undefined; mix?: Mix | undefined; words?: Binding["words"] } = {}): void {
  const binding: Binding = { element: -1, target, expression: rangeOf(value), shape: "general", mask, ...(found.written !== undefined && { unless: rangeOf(found.written.test) }), ...(called !== undefined && { called }), ...(mix !== undefined && { mix }), ...(words !== undefined && { words }) };
  (found.inRow?.model.bindings ?? component.bindings).push(binding);
  component.syntax.bindingFor.set(binding, { ...found, value });
  nodes.push(value);
}

// The same function again would not count as a change.
const callOf = (name: string): string => `(...$given) => ${name}(...$given)`;

function addPass(work: Work, component: ComponentWork, names: Names, nodes: Node[], found: BindingSyntax, attribute: JsxAttribute, value: Node): void {
  const attributes = found.pass?.attributes ?? [];
  const hidden = found.pass?.hidden;
  const given = attributes.flatMap((entry, slot) => (entry === undefined || isState(entry) ? [] : [{ entry, slot }]));
  const isExpression = (entry: JsxAttribute): boolean => entry.initializer !== undefined && isJsxExpression(entry.initializer);
  const opening = attribute.parent.parent as JsxTagged;
  const called = calledIn(work, component, opening);
  const name = jsxAttributeName(attribute);
  const isText = factOf(work, opening)?.texts.includes(name) === true;
  const isFirst = given.find(({ entry }) => isExpression(entry))?.entry === attribute;
  const mark = isCalled(work, attribute) ? (readMask(component, names, value) === 0 && !readsRow(names, value) ? "void 0" : "{}") : undefined;
  for (const { entry, slot } of given) {
    const mix = found.pass?.mixes?.[slot];
    const pushed = entry === attribute && mark === undefined ? pushedName(work, component, names, attribute) : undefined;
    const text = pushed === undefined || pushed.reads === 0 ? mark : callOf(pushed.name);
    if (entry === attribute) add(component, nodes, found, { kind: "pass", slot, text: mix === undefined ? text : undefined, ...(hidden !== undefined && { hidden }), ...(text === undefined && mix === undefined && isHeldFunction(names, value) && { again: true }), ...(mix === undefined && isOwnName(jsxAttributeName(attribute)) && { own: true }) }, value, found.reads, { called, mix, words: isText || mix?.join !== undefined ? wordsOf(work, name, value) : undefined });
    else if (isFirst && !isExpression(entry)) {
      const binding: Binding = { element: -1, target: { kind: "pass", slot, text: mix === undefined ? literalText(entry) : undefined }, expression: rangeOf(entry), shape: "general", mask: found.reads, ...(mix !== undefined && { mix: { ...mix, value: literalText(entry) } }) };
      (found.inRow?.model.bindings ?? component.bindings).push(binding);
      component.syntax.bindingFor.set(binding, { ...found, value: entry });
    }
  }
}

function calledIn(work: Work, component: ComponentWork, opening: JsxTagged): true | string | undefined {
  const calls = factOf(work, opening)?.calls ?? [];
  if (calls.length === 0) return undefined;
  const { parent } = opening;
  const inner = isJsxElement(parent) && parent.openingElement === opening ? significant(parent.children) : [];
  const child = inner.length === 1 ? inner[0]?.node : undefined;
  const values = [
    ...opening.attributes.properties.flatMap((attribute) => (isJsxAttribute(attribute) && calls.includes(jsxAttributeName(attribute)) ? [attributeValue(attribute)] : [])),
    ...(calls.includes("children") && child !== undefined && isJsxExpression(child) ? [child.expression] : []),
  ];
  const tests: string[] = [];
  for (const value of values) {
    if (value === undefined) continue;
    const node = unwrap(value);
    if (isFunctionLike(node) || component.syntax.bodyFunctions.some(({ name }) => isIdentifier(node) && name === node.text)) return true;
    if (optionalPropAt(node) !== undefined) tests.push(node.getText());
  }
  return tests.length === 0 ? undefined : tests.map((test) => `typeof ${test} === "function"`).join(" || ");
}

interface StyleGroup {
  entries: readonly { key: string; value: Node }[];
  // Writing one of them alone could leave the element with the wrong one of two.
  ordered: boolean;
}

const keyedEntries = (object: ObjectLiteralExpression): { key: string; value: Node }[] => object.properties.flatMap((entry) => keyedValue(entry) ?? []);
const important = /!\s*important/i;
const isImportant = (value: Node): boolean => important.test(value.getText());

// Whether a value is a text with something in it, whatever its type says: a type `string` holds the empty text too, which is no value in CSS.
function hasText(value: Node): boolean {
  const node = unwrap(value);
  if (isConditionalExpression(node)) return hasText(node.whenTrue) && hasText(node.whenFalse);
  if (isTemplateExpression(node)) return [node.head, ...node.templateSpans.map(({ literal }) => literal)].some(({ text }) => text.trim() !== "");
  return (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) && node.text.trim() !== "";
}

// Of all styles in the module, the values whose type may be asked for, so that they are asked for together.
function laterValues(work: Work): Node[] {
  const found: Node[] = [];
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || jsxAttributeName(node).toLowerCase() !== "style") return undefined;
    const value = attributeValue(node);
    const object = value === undefined ? undefined : unwrap(value);
    const entries = object !== undefined && isObjectLiteralExpression(object) ? keyedEntries(object) : [];
    found.push(...entries.flatMap(({ key, value: later }, at) => (!hasText(later) && entries.slice(0, at).some((one) => styleNamesMeet(one.key, key)) ? [later] : [])));
    return undefined;
  });
  return found;
}

// Those of them that always have a value which is not important, asked for once for the whole module.
function alwaysThere(work: Work): ReadonlySet<Node> {
  const { queries, session } = work.input;
  const known = work.always;
  if (known?.generation === session.generation()) return known.values;
  const all = laterValues(work);
  const types = typesOf(work, all);
  queries.prime(all.map((node) => types.get(node) as Type));
  const isThere = (type: Type): boolean => queries.shape(type) === "number" || queries.literals(type)?.every((text) => text.trim() !== "" && !important.test(text)) === true;
  const values = new Set(all.filter((node) => isThere(types.get(node) as Type)));
  work.always = { generation: session.generation(), values };
  return values;
}

// The entries by the sides they share, those that nothing moves left out.
export function styleGroups(work: Work, object: ObjectLiteralExpression, moves: (value: Node) => boolean): StyleGroup[] {
  const entries = keyedEntries(object);
  const moving = new Set(entries.filter(({ value }) => moves(value)));
  if (moving.size === 0) return [];
  let groups: (typeof entries)[] = [];
  for (const entry of entries) {
    const met = groups.filter((group) => group.some(({ key }) => styleNamesMeet(key, entry.key)));
    groups = [...groups.filter((group) => !met.includes(group)), [...met.flat(), entry]];
  }
  const found = groups.filter((group) => group.some((entry) => moving.has(entry))).map((group) => entries.filter((entry) => group.includes(entry)));
  const pairs = found.map((group) => group.flatMap((first, at) => group.slice(at + 1).flatMap((then) => ((moving.has(first) || moving.has(then)) && styleNamesMeet(first.key, then.key) ? [[first, then] as const] : []))));
  // Where a fixed entry comes first, writing the later one alone is enough, if it has a value each time and none of the two is important.
  const overFixed = pairs.flat().filter(([first, then]) => !moving.has(first) && !isImportant(first.value) && !isImportant(then.value)).map(([, then]) => then.value);
  const always = new Set(overFixed.filter(hasText));
  const asked = overFixed.filter((value) => !always.has(value));
  if (asked.length > 0) retryOnce(work, () => {
    const there = alwaysThere(work);
    for (const node of asked) if (there.has(node)) always.add(node);
  });
  return found.map((group, at) => ({ entries: group, ordered: pairs[at]?.some(([first, then]) => moving.has(first) || !always.has(then.value)) === true }));
}

function styleEntries(work: Work, component: ComponentWork, names: Names, nodes: Node[], found: BindingSyntax, object: ObjectLiteralExpression): void {
  for (const entry of object.properties) if (keyedValue(entry) === undefined) refuseStyle(work, entry);
  const moves = (entry: Node): boolean => (found.inRow === undefined ? readMask(component, names, entry) !== 0 : !isLiteralInitialiser(unwrap(entry)));
  for (const { entries, ordered } of styleGroups(work, object, moves)) {
    const written = entries.map(({ key: property, value }) => ({ property, value, mask: readMask(component, names, value) }));
    if (ordered) add(component, nodes, found, { kind: "style", form: "ordered", entries: written.map((entry) => ({ ...entry, value: rangeOf(entry.value) })) }, object, written.reduce((all, { mask }) => all | mask, 0));
    else for (const { property, value, mask } of written) if (moves(value)) add(component, nodes, found, { kind: "style", form: "literal", property }, value, mask);
  }
}

function checkScript(work: Work, expression: JsxExpression): void {
  const { parent } = expression;
  const inText = isJsxElement(parent);
  if (!inText && !(isJsxAttribute(parent) && scriptUrls.has(jsxAttributeName(parent).toLowerCase()))) return;
  const opening = inText ? parent.openingElement : (parent.parent.parent as JsxTagged);
  if (hostNames(work.tags, opening)?.includes("script") === true) {
    refuse(
      work,
      inText ? expression : parent,
      "A binding on a `<script>` element",
      "A script runs once, when the page loads, and one that follows state could run whatever text the state holds.",
      `Put the code in \`$effect(() => { … })\`, or load a script when it is needed with \`$client(async () => { await import("…"); })\`.`,
    );
  }
}

function isEdited(expression: Node): boolean {
  for (let current = expression.parent; current !== undefined && !isSourceFile(current); current = current.parent) {
    if (isJsxElement(current) && current.openingElement.attributes.properties.some((attribute) => isJsxAttribute(attribute) && jsxAttributeName(attribute) === "contenteditable")) return true;
  }
  return false;
}

function insideHead(work: Work, expression: Node, heads: ReadonlySet<string>): boolean {
  for (let current = expression.parent; current !== undefined && !isSourceFile(current); current = current.parent) {
    if (isJsxElement(current) && !isHostElement(work.tags, current.openingElement) && heads.has(jsxTagName(current.openingElement))) return true;
  }
  return false;
}

function reportHead(work: Work, names: Names, expression: JsxExpression): void {
  const read = identifiersIn(expression).find((id) => names.get(id)?.own !== undefined) ?? expression;
  const name = isIdentifier(read) ? read.text : "";
  reportAt(work, ss1030, expression, name);
}

export function findBindings(work: Work, names: Names): readonly Node[] {
  const nodes: Node[] = [];
  const heads = headImportNames(work.input.tree);
  for (const component of rootedComponents(work)) {
    const { syntax } = component;
    for (const found of syntax.bindings) attempt(() => {
      const { expression } = found;
      if (readsFailed(names, expression) || failedIn(component, expression)) return;
      if (heads.size > 0 && insideHead(work, expression, heads)) {
        reportHead(work, names, expression);
        return;
      }
      if (found.branch !== undefined) {
        checkBranchPosition(work, component, expression);
        return;
      }
      if (found.list !== undefined || found.clientList !== undefined) {
        checkListPosition(work, component, expression, found.list === undefined ? "A client list" : "A projection", found.inRow?.row);
        return;
      }
      if (found.key === true) return;
      if (found.bare === true) {
        add(component, nodes, found, { kind: "part", prop: undefined }, expression, 0);
        return;
      }
      checkScript(work, expression);
      const value = (found.rest ?? expression.expression) as Expression;
      const parent = expression.parent;
      if (found.pass !== undefined) {
        addPass(work, component, names, nodes, found, parent as JsxAttribute, value);
        return;
      }
      if (found.part !== undefined) {
        const pushed = pushedName(work, component, names, parent as JsxAttribute);
        add(component, nodes, found, { kind: "part", prop: jsxAttributeName(parent as JsxAttribute), ...(pushed !== undefined && pushed.reads !== 0 && { text: callOf(pushed.name) }), ...(isHeldFunction(names, value) && { again: true }) }, value, found.reads);
        return;
      }
      if (isJsxAttribute(parent)) {
        const opening = parent.parent.parent as JsxTagged;
        const name = jsxAttributeName(parent);
        const lower = name.toLowerCase();
        if (name === "use" || name === "load") {
          const read = component.states.filter(({ bit }) => (found.reads & (1 << bit)) !== 0);
          const given = name === "use" && read.every((one) => component.syntax.waiting.has(one)) ? givenToBehaviour(value) : undefined;
          if (given !== undefined) {
            add(component, nodes, found, { kind: "behaviour", given: !isHostElement(work.tags, parent.parent.parent as JsxTagged) }, given, found.reads);
            return;
          }
          const [state] = read;
          const prop = component.receives.some((received) => received.state === state) ? state?.name : undefined;
          refuseBuildAttribute(work, parent, { waiting: read.every((one) => component.syntax.waiting.has(one)) ? state : undefined, prop });
        }
        const tags = hostNames(work.tags, opening) ?? [];
        const control = oneAnswer(work, opening, (name) => isControl(name, lower), `\`${lower}\` bound to state`);
        if (control === undefined) return;
        const given = ownOf(component, opening);
        const own = given?.states.get(name);
        const mix = given === undefined ? undefined : mixOf(component, given, name);
        if (given !== undefined && mix === undefined) component.unmixed.push({ at: opening.getStart(), name });
        if (mix !== undefined && control) {
          refuse(
            work,
            parent,
            `\`${name}\` on \`<${jsxTagName(opening)}>\`, whose element has \`${name}\` of its own${passedTo(work, component.fn, ownName(name, slotUses.get(opening)?.prop ?? "")) || ","}`,
            "What the visitor enters is written back to one state.",
            `Leave \`${name}\` out on one of the two.`,
          );
        }
        if (control) {
          if (found.inRow !== undefined && work.input.part === undefined) checkRowControl(work, names, parent, value);
          const bound = stateOf(names, unwrap(value));
          if (bound?.local !== undefined && bound.origin === undefined) {
            refuse(
              work,
              parent,
              `\`${lower}\` bound to a member of a resource alone`,
              "What the visitor enters is written back to the state behind a control, and a resource is only read.",
              lower === "checked"
                ? `Keep the choice in a \`$state\` of its own that a handler sets, or bind an expression: \`checked={${value.getText()} === true}\`.`
                : `Keep the text in a \`$state\` of its own that a handler sets, or bind an expression: \`value={${value.getText()} ?? ""}\`.`,
            );
          }
          if (lower === "value" && inputType(opening) === "file") refuseFileValue(work, parent);
          add(component, nodes, { ...found, control }, { kind: "property", name: lower, ...(isOptional(work, component, value) && { optional: true }) }, value, found.reads | (own === undefined ? 0 : 1 << own.bit), { mix });
          return;
        }
        if (lower === "srcdoc") {
          refuse(
            work,
            parent,
            found.inRow === undefined ? "An `srcdoc` attribute bound to state" : "An `srcdoc` attribute filled in a client-list row",
            "`srcdoc` is a whole document as text, and client code writes no HTML from text.",
            `Make the document a page of the site and bind its address: \`src={\`/preview/\${id}/\`}\`.`,
          );
        }
        const inner = unwrap(value);
        if (tags.some((name) => isUrlAttribute(lower, name))) {
          add(component, nodes, found, { kind: "url", name: lower, media: tags.every((name) => isMediaUrl(lower, name)) }, value, found.reads | (own === undefined ? 0 : 1 << own.bit), { mix });
        } else if (lower === "class") {
          const entries = classEntries(work, inner);
          const target: BindingTarget = entries === undefined ? { kind: "class", form: "string" } : { kind: "class", form: "literal", entries };
          add(component, nodes, found, target, value, found.reads | (own === undefined ? 0 : 1 << own.bit), { mix });
        } else if (lower === "style" && mix === undefined && isObjectLiteralExpression(inner)) {
          styleEntries(work, component, names, nodes, found, inner);
        } else if (lower === "style") {
          add(component, nodes, found, { kind: "style", form: "string" }, value, found.reads | (own === undefined ? 0 : 1 << own.bit), { mix, words: wordsOf(work, "style", value) });
        } else {
          add(component, nodes, found, { kind: "attribute", name }, value, found.reads | (own === undefined ? 0 : 1 << own.bit), { mix });
        }
        return;
      }
      if (!isJsxElement(parent)) {
        refuse(work, expression, "A text binding that is not a child of a host element or of a component", "The browser finds the text by the element around it, and a fragment is none.", `Put an element around it: \`<span>${expression.getText()}</span>\`.`);
      }
      const host = isHostElement(work.tags, parent.openingElement);
      if (!host || significant(parent.children).length !== 1) {
        const tag = jsxTagName(parent.openingElement);
        const bare = host && oneAnswer(work, parent.openingElement, (name) => unwrappable.has(name), found.inRow === undefined ? "text bound to state beside other children" : "text filled beside other children");
        if (bare === undefined) return;
        if (bare || !isHtml(work, expression, component.syntax.rootElement as HostElement)) {
          refuse(
            work,
            expression,
            `A text binding that needs a \`<span>\` wrapper in \`<${tag}>\``,
            "A text beside other children is found by a `<span>` the compiler puts around it, which cannot stand here.",
            `Make it the only child of \`<${tag}>\`, with the rest of the text in one template literal: \`<${tag}>{\`Total: \${${(value as Node).getText()}}\`}</${tag}>\`.`,
          );
        }
        found.element = expression;
      }
      add(component, nodes, found, { kind: "text", ...(isEdited(expression) && { edited: true }) }, value, found.reads);
    });
    nodes.push(...holdBindings(work, component));
    component.bindings.sort((a, b) => a.expression.start - b.expression.start);
    for (const { bindings } of listsIn(component)) bindings.sort((a, b) => placeInFlush(component, a) - placeInFlush(component, b));
  }
  return nodes;
}

function attributeTarget(name: string, tags: readonly string[], html: boolean, shape: Shape): BindingTarget {
  const lower = name.toLowerCase();
  const reflected = reflectedProperties.get(lower);
  if (reflected !== undefined && html && (shape === reflected.shape || lower === "hidden") && tags.every((tag) => reflected.elements?.has(tag) ?? true)) {
    return { kind: "property", name: reflected.property };
  }
  const aria = ariaProperties.get(lower);
  if (aria !== undefined) return { kind: "aria", property: aria };
  if (booleanAttributes.has(lower)) return { kind: "boolean", name };
  return { kind: "attribute", name };
}

function causeOf(work: Work, component: ComponentWork, { mask }: Binding): string {
  const state = component.states.find(({ bit }) => (mask & (1 << bit)) !== 0);
  if (state === undefined) return "";
  const prop = component.receives.find((received) => received.state === state)?.prop;
  return `, because it follows \`${state.name}\`${prop === undefined ? "" : passedTo(work, component.fn, prop).replace(/,$/, "")}`;
}

export function setShapes(work: Work, types: ReadonlyMap<Node, Type>, names: Names): void {
  for (const component of rootedComponents(work)) {
    const root = component.syntax.rootElement as HostElement;
    for (const [binding, found] of component.syntax.bindingFor) attempt(() => {
      const node = found.value ?? (found.expression.expression as Node);
      const { held } = binding;
      const given = types.get(node);
      const type = binding.mix !== undefined ? undefined : held === undefined || binding.target.kind === "pass" || given === undefined ? given : work.input.queries.member(given, held.prop);
      binding.shape = type === undefined ? "general" : work.input.queries.shape(type);
      // Class names and styles of both sides are joined to one text.
      if (binding.mix?.join !== undefined) binding.shape = "string";
      if (binding.target.kind === "property" && type !== undefined) binding.shape = work.input.queries.givenShape(type);
      if (binding.target.kind === "text" && binding.shape === "general" && type !== undefined && work.input.queries.names(type, undefined)) binding.shape = "string";
      const { target, shape } = binding;
      if (target.kind === "behaviour") {
        if (type !== undefined) checkJson(work, node, type);
        return;
      }
      if (target.kind === "text" && found.inRow !== undefined && !isRowText(work, node, type)) return;
      if (target.kind === "text" && (isArrowFunction(unwrap(node)) || isFunctionExpression(unwrap(node)))) {
        refuse(
          work,
          node,
          "A function that reads state, written between the tags,",
          "What stands between tags and follows state is a text that the browser writes, and a function is none.",
          "Give it as an attribute, which the component gets as a live prop: `<Value children={(value) => …} />`.",
        );
      }
      if (target.kind === "text" && shape !== "string" && shape !== "number") {
        const call = unwrap(node);
        if (isCallExpression(call) && propAt(call.expression) !== undefined && type !== undefined && work.input.queries.rendersHtml(type)) {
          refuse(
            work,
            node,
            `\`${node.getText()}\`, which makes elements from what follows state,`,
            "The function that is given is a component of its own, and the entries of the object it is called with are its props. The compiler has to see their names.",
            `Call it with one object, written out: \`{${call.expression.getText()}({ name: … })}\`.`,
          );
        }
        const text = isConditionalExpression(node) || isBinaryExpression(node) ? `(${node.getText()})` : node.getText();
        const mixed = type === undefined ? undefined : work.input.queries.mixed(type);
        refuse(
          work,
          node,
          "A text binding whose type is not `string` or `number`",
          `The browser writes this text itself${causeOf(work, component, binding)}, and \`${node.getText()}\` has the type \`${type === undefined ? "unknown" : work.input.session.typeToString(type)}\`.`,
          mixed !== undefined ? `Make one text of both: \`{String(${mixed.empty ? `${text} ?? ""` : node.getText()})}\`.` : `Make a text of it: \`{${text} ?? ""}\` where it can be empty, \`{String(${text} ?? "")}\` where that is a number, \`{String(${node.getText()})}\` for any other value, or \`{test ? "yes" : "no"}\` for a boolean.`,
        );
      }
      const optional = binding.mix !== undefined || (shape === "general" && type !== undefined && work.input.queries.plain(type));
      const attribute = target.kind === "pass" && held === undefined ? found.expression.parent : undefined;
      if (attribute !== undefined && isJsxAttribute(attribute) && !isJsxAttribute(node) && binding.words === undefined && (given === undefined || !work.input.queries.plain(given)) && !isPassedOn(names, node) && factOf(work, attribute.parent.parent as JsxTagged)?.texts.includes(jsxAttributeName(attribute)) === true) {
        const [name] = partsOf(jsxAttributeName(attribute));
        refuse(
          work,
          node,
          `A \`${name}\` for an element that \`<Slot>\` writes, whose value is no text and whose names are not written out,`,
          "The browser puts what follows state on the element as one text, and it cannot see the names in this value.",
          name === "class" ? 'Write the names in place, `class={{ open: count > 0 }}`, or give a string, `class={open ? "menu open" : "menu"}`.' : "Write the properties in place, `style={{ width: `${size}px` }}`, or give a string.",
        );
      }
      if (target.kind === "class" && target.form === "string" && shape !== "string" && !optional) refuseClass(work, node);
      if (target.kind === "style" && target.form === "string" && shape !== "string" && !optional) refuseStyle(work, node);
      if (target.kind === "attribute") {
        const { parent } = found.expression;
        const opening = (held === undefined ? parent.parent.parent : parent.parent) as JsxTagged;
        if (held !== undefined && binding.mix === undefined && !slotUses.has(opening) && givenTo(work, component.fn)?.get(held.prop)?.text !== true && /^(class|style)$/i.test(held.prop) && (type === undefined || !work.input.queries.plain(type))) {
          refuse(
            work,
            node,
            `A spread that holds the live prop \`${held.prop}\`, whose type is not a string${passedTo(work, component.fn, held.prop) || ","}`,
            `The names in an object or an array for \`${held.prop}\` have to be written on the element.`,
            `Take \`${held.prop}\` out of the props, \`({ ${held.prop}, ...rest })\`, and write it after the spread as an object literal, or have the parent pass a string.`,
          );
        }
        binding.target = attributeTarget(target.name, hostNames(work.tags, opening) ?? [], isHtml(work, found.element, root), shape);
      }
    });
  }
}
