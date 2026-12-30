import { isMediaUrl, isUrlAttribute, scriptUrls, spreadProblem } from "../html-tables.ts";
import { isOwnName, isIdentifier, isJsxAttribute, isJsxExpression, isJsxSelfClosingElement, isJsxSpreadAttribute, isObjectLiteralExpression, type JsxAttribute, type JsxSpreadAttribute, type JsxTagged, jsxAttributeName, jsxOpenings, jsxTagName, type Node, NodeFlags, unwrap, walk } from "../ts/nodes.ts";
import { keyedValue } from "./bindings.ts";
import { declaredAt, type Names } from "./captures.ts";
import { failFunctions, outsideReturn, readMask } from "./classify.ts";
import { inputType, isControl } from "./controls.ts";
import { attempt, type ComponentWork, contains, guarded, liveComponents, rangeOf, refuse, reportForm, type Work } from "./index.ts";
import { checkBefore, heldBy, type HeldProps, isKept, isState, mixOf, ownOf, passedTo, readOfHeld, sourceOf } from "./live-props.ts";
import type { ClientListForm } from "./lists.ts";
import type { Binding, BindingTarget, Mix, StateVariable } from "./model.ts";
import { literalText } from "./parts.ts";
import { hostNames, insideHead, isHostElement, oneAnswer } from "./tags.ts";

export function refuseHeadSpreads(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxSpreadAttribute(node)) return undefined;
    const opening = node.parent.parent as JsxTagged;
    if (isHostElement(work.tags, opening) && insideHead(work, opening)) {
      reportForm(work, node, "A spread attribute on an entry of `<Head>`, whose name decides what it replaces,", "A page replaces the `<title>` or `<meta>` of its layout by name, and the names in an object are known only at render.", `Write the attributes out: \`<${jsxTagName(opening)} name="description" content={…} />\`.`);
    }
    return undefined;
  });
}

function targetOf(work: Work, component: ComponentWork, opening: JsxTagged, spread: JsxSpreadAttribute, prop: string): BindingTarget | undefined {
  const lower = prop.toLowerCase();
  const why = passedTo(work, component.fn, prop);
  const problem = spreadProblem(prop);
  if (problem !== undefined) {
    refuse(
      work,
      spread,
      `A spread that holds the live prop \`${prop}\` (${problem})${why}`,
      "An element cannot take an attribute of that name from an object.",
      `Take \`${prop}\` out of the props, \`({ ${prop}, ...rest })\`, spread \`{...rest}\`, and write \`${prop}\` where the element can use it.`,
    );
  }
  const control = oneAnswer(work, opening, (tag) => isControl(tag, lower), `\`${lower}\` bound to state`);
  if (control === undefined) return undefined;
  const tags = hostNames(work.tags, opening) ?? [];
  if (lower === "value" && inputType(opening) === "file") refuseFileValue(work, spread);
  if (control) return { kind: "property", name: lower, optional: true };
  if (scriptUrls.has(lower) && tags.includes("script")) {
    refuse(work, spread, `A spread that gives a \`<script>\` element the live prop \`${prop}\`${why}`, "State that chooses which script runs would let any text in the state run code.", `Pass \`${prop}\` a value of the build, or load the script in \`$client(async () => { await import("…"); })\`.`);
  }
  if (lower === "srcdoc" || lower === "children") {
    refuse(
      work,
      spread,
      `A spread that holds the live prop \`${prop}\`${why}`,
      lower === "srcdoc" ? "`srcdoc` is a whole document as text, and client code writes no HTML from text." : "Children are JSX of the build, and what follows state is text.",
      lower === "srcdoc" ? `Take \`${prop}\` out of the props and point \`src\` at a page instead.` : `Take \`children\` out of the props, \`({ children, ...rest })\`, and write \`<${jsxTagName(opening)} {...rest}>{children}</${jsxTagName(opening)}>\`.`,
    );
  }
  if (tags.some((tag) => isUrlAttribute(lower, tag))) return { kind: "url", name: lower, media: tags.every((tag) => isMediaUrl(lower, tag)) };
  return { kind: "attribute", name: prop };
}

export function refuseFileValue(work: Work, at: Node): never {
  return refuse(work, at, "`value` bound to state on a file input, which a page may not set,", "The browser lets only the visitor choose a file.", "Remove `value`, and read the choice in a handler: `onChange={(e) => (file = e.currentTarget.files?.[0]?.name ?? \"\")}`.");
}

function hold(component: ComponentWork, held: HeldProps, element: Node, target: BindingTarget, state: StateVariable, name: string, reads: number, inRow?: ClientListForm, mix?: Mix): void {
  const { spread } = held;
  const { prop, text } = readOfHeld(component, held, state, name);
  const binding: Binding = { element: -1, target, expression: rangeOf(spread.expression), shape: "general", mask: reads, held: { prop, text, local: state.local as string }, ...(mix !== undefined && { mix }) };
  (inRow?.model.bindings ?? component.bindings).push(binding);
  component.syntax.bindingFor.set(binding, { expression: spread, element, reads, value: spread.expression, control: target.kind === "property", ...(inRow && { inRow }) });
}

// A spread of the props is one binding for each live prop it holds. Returns the nodes whose types tell the shapes.
export function holdBindings(work: Work, component: ComponentWork): Node[] {
  const { syntax } = component;
  const nodes: Node[] = [];
  for (const { element, reads, pass, held, inRow } of syntax.passes) {
    const isExpression = (entry: JsxAttribute): boolean => entry.initializer !== undefined && isJsxExpression(entry.initializer);
    const isAlone = !pass.attributes.some((entry) => entry !== undefined && !isState(entry) && isExpression(entry));
    pass.attributes.forEach((entry, slot) => {
      if (isState(entry)) hold(component, held, element, { kind: "pass", slot, text: undefined }, entry, "", reads, inRow, pass.mixes?.[slot]);
      else if (entry !== undefined && isAlone) {
        const mix = pass.mixes?.[slot];
        const binding: Binding = { element: -1, target: { kind: "pass", slot, text: mix === undefined ? literalText(entry) : undefined }, expression: rangeOf(entry), shape: "general", mask: reads, ...(mix !== undefined && { mix: { ...mix, value: literalText(entry) } }) };
        (inRow?.model.bindings ?? component.bindings).push(binding);
        syntax.bindingFor.set(binding, { expression: held.spread, element, reads, value: entry, ...(inRow && { inRow }) });
      }
    });
  }
  for (const opening of jsxOpenings(component.fn)) attempt(() => {
    if (!isHostElement(work.tags, opening)) return;
    const { properties } = opening.attributes;
    const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
    const own = ownOf(component, opening);
    for (const spread of properties) {
      const held = heldBy(component, spread);
      if (held === undefined || held.states.size === 0) continue;
      outsideReturn(work, component, spread);
      if (syntax.bindings.some(({ clientList }) => clientList !== undefined && contains(clientList.row, spread))) {
        refuse(work, spread, `A spread that holds a live prop in a client-list row${passedTo(work, component.fn)}`, "The browser makes these rows, so the compiler has to see each attribute.", `Write the attributes out: \`<${jsxTagName(opening)} class={${held.base}.class} title={${held.base}.title}>\`.`);
      }
      const isOwn = own?.spread === spread;
      const later = isOwn ? [] : properties.filter((other) => isJsxSpreadAttribute(other) && other !== own?.spread && other.getStart() > spread.getStart());
      for (const other of later) {
        const names = [...held.states.keys()].filter((prop) => !isOwnName(prop));
        const special = names.find((prop) => !isPlainOn(work, opening, prop.toLowerCase()));
        if (special !== undefined || (heldBy(component, other)?.states.size ?? 0) > 0) {
          refuse(
            work,
            other,
            `A spread after one that holds a live prop, which it could replace${passedTo(work, component.fn) || ","}`,
            "Only the build knows the names in the second object, so the browser could not tell whether the live value still counts.",
            `Put \`${other.getText()}\` before \`${spread.getText()}\`, or write its attributes out.`,
          );
        }
        for (const name of names) component.withheld.push({ at: other.getStart(), name });
      }
      for (const [prop, state] of held.states) {
        // What a given element has of its own is no attribute of another one.
        if (isOwnName(prop)) continue;
        const others = isOwn ? properties.map((other) => (other === spread ? undefined : heldBy(component, other)?.states.get(prop))).find((found) => found !== undefined) : undefined;
        const same = properties.filter(isJsxAttribute).find((attribute) => jsxAttributeName(attribute).toLowerCase() === prop.toLowerCase());
        if (others !== undefined && same === undefined) continue;
        if (isOwn && same !== undefined) {
          const isText = same.initializer === undefined || !isJsxExpression(same.initializer);
          const target = isText ? targetOf(work, component, opening, held.spread, prop) : undefined;
          if (target !== undefined) hold(component, held, element, target, state, prop, 1 << state.bit, undefined, mixOf(component, held, prop, literalText(same)));
          continue;
        }
        if (same !== undefined && !isKept(component, state)) checkBefore(work, component, same, [held.spread]);
        const target = same === undefined ? targetOf(work, component, opening, held.spread, prop) : undefined;
        const mixed = isOwn ? undefined : own?.states.get(prop);
        if (target !== undefined && own !== undefined && !isOwn && mixed === undefined) component.unmixed.push({ at: opening.getStart(), name: prop });
        if (target !== undefined) hold(component, held, element, target, state, prop, (1 << state.bit) | (mixed === undefined ? 0 : 1 << mixed.bit), undefined, own === undefined || isOwn ? undefined : mixOf(component, own, prop));
      }
      nodes.push(held.spread.expression);
    }
  });
  return nodes;
}

function isPlainOn(work: Work, opening: JsxTagged, name: string): boolean {
  const tags = hostNames(work.tags, opening);
  return tags?.every((tag) => !isUrlAttribute(name, tag) && !isControl(tag, name)) === true;
}

// The names an object holds for certain: one written in the spread, or in a constant of the module or the component.
function namesIn(work: Work, component: ComponentWork, names: Names, spread: JsxSpreadAttribute): string[] {
  const given = unwrap(spread.expression);
  const start = isIdentifier(given) ? names.get(given)?.declaration?.start : undefined;
  const found = start === undefined ? undefined : declaredAt(component, start, work);
  const written = found !== undefined && (found.declaration.parent.flags & NodeFlags.Const) !== 0 && isIdentifier(found.declaration.name) ? unwrap(found.initialiser) : given;
  return isObjectLiteralExpression(written) ? written.properties.flatMap((entry) => keyedValue(entry)?.key ?? []) : [];
}

export function checkSpreads(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    walk(component.fn, guarded((node) => {
      if (!isJsxSpreadAttribute(node) || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
      const mask = readMask(component, names, node.expression);
      if (mask !== 0) {
        component.syntax.failed.add(node);
        failFunctions(component, names);
        refuse(work, node, "A spread attribute that reads state", `The compiler writes one statement for each attribute that follows state, and an object does not show their names.${sourceOf(work, component, component.states.filter(({ bit }) => (mask & (1 << bit)) !== 0))}`, `Write each attribute out in the place of \`${node.getText()}\`, for example \`title={value.title} hidden={value.hidden}\`.`);
      }
      for (const attribute of (node.parent.parent as JsxTagged).attributes.properties) {
        if (attribute.getStart() > node.getStart()) break;
        const held = attribute === node ? undefined : heldBy(component, attribute);
        const twice = held && held.rename?.from === undefined ? namesIn(work, component, names, node).find((name) => [...held.states.keys()].some((prop) => prop.toLowerCase() === name.toLowerCase())) : undefined;
        if (twice !== undefined) reportForm(work, node, `A spread that holds \`${twice}\`, which \`${attribute.getText()}\` before it holds as a live prop${passedTo(work, component.fn, twice) || ","}`, "The later value would stand in the page, and the browser would write the earlier one over it.", `Put \`${node.getText()}\` before \`${attribute.getText()}\`, or leave \`${twice}\` out of the object.`);
        const bound = component.syntax.bindings.some(({ expression }) => (expression.parent as Node) === attribute);
        if (isJsxAttribute(attribute) && bound && !isPlainOn(work, node.parent.parent as JsxTagged, jsxAttributeName(attribute).toLowerCase())) {
          reportForm(work, attribute, "A URL, a `value` or a `checked` bound to state before a spread, which could replace it,", "The browser checks or keeps the value of such an attribute by rules of its own, which an object does not follow.", `Write it after the spread: \`${node.getText()} ${attribute.getText()}\`.`);
        } else if (isJsxAttribute(attribute) && bound) {
          const name = jsxAttributeName(attribute);
          if (namesIn(work, component, names, node).some((held) => held.toLowerCase() === name.toLowerCase())) {
            reportForm(work, node, `A spread that holds \`${name}\`, which the element binds to state before it,`, "The later value would stand in the page, and the browser would write the earlier one over it.", `Write the attribute after the spread, \`${node.getText()} ${attribute.getText()}\`, or leave \`${name}\` out of the object.`);
          }
        }
      }
      return undefined;
    }));
  }
}
