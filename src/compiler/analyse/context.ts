import {
  type CallExpression,
  findJsxAttribute,
  isIdentifier,
  isJsxAttribute,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isLiveContextCall,
  isPropertyAccessExpression,
  isSourceFile,
  isSpreadElement,
  isVariableDeclaration,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  providedContext,
  runeOf,
  walk,
  holderOf,
} from "../ts/nodes.ts";
import { contextId } from "./ids.ts";
import { guarded, rangeOf, refuse, reportForm, type Work } from "./index.ts";
import { failNames } from "./failed.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";

function readDeclaration(work: Work, call: CallExpression): void {
  const live = isLiveContextCall(call);
  const rune = live ? "$context.live" : "$context";
  if (isPropertyAccessExpression(call.expression) && !live) {
    refuse(work, call, `A call of \`${call.expression.getText()}\``, "A context is made by `$context` for the build, or by `$context.live` for state that components share.", "Write `const Name = $context<T>();`, or `const Name = $context.live<T>();` where the value is state.");
  }
  const declaration = declarationOf(call);
  const atModuleScope = declaration !== undefined && isSourceFile(declaration.parent.parent.parent);
  if (!atModuleScope || !isIdentifier(declaration.name) || keyword(declaration) !== "const") {
    refuse(
      work,
      call,
      `A call of \`${rune}\` that is not the whole initialiser of a \`const\` at module scope`,
      "Providers and readers in every module have to name the same context.",
      `Declare it outside every function, alone in its statement: \`export const ${declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "Name"} = ${call.getText()};\`.`,
    );
  }
  if (call.arguments.length > (live ? 0 : 1) || call.arguments.some(isSpreadElement)) {
    refuse(
      work,
      call,
      live ? "A call of `$context.live` with an argument" : "A call of `$context` with more than its fallback",
      live ? "A live context has no fallback: its values are the state of the component that provides it." : "It takes one value, which is read where no provider is around the reader.",
      live
        ? `Write \`const ${declaration.name.text} = $context.live<T>();\` and give the first values in the provider: \`<${declaration.name.text}.Provider value={{ size }}>\`, where \`size\` is a \`$state\`.`
        : `Write \`const ${declaration.name.text} = $context(fallback);\` with one value; to give several, put them in one object.`,
    );
  }
  const name = declaration.name.text;
  const fact = work.shared.get(name);
  work.module.contexts.push({ name, id: fact?.kind === "context" && fact.live ? contextId(work.input, fact) : "", call: rangeOf(call) });
}

function checkUse(work: Work, call: CallExpression): void {
  const parent = holderOf(call);
  const declaration = isVariableDeclaration(parent) ? parent : undefined;
  const placed = declaration !== undefined && keyword(declaration) === "const" && work.components.some((component) => atTopLevel(component, declaration));
  const [context, second] = call.arguments;
  const named = context !== undefined && isIdentifier(context) ? context.text : "Name";
  if (!placed || !isIdentifier(call.expression)) {
    if (declaration !== undefined) failNames(work.components, declaration);
    refuse(
      work,
      call,
      "A call of `$use` that is not the whole initialiser of a `const` at the top level of a component",
      "A component reads a context once, before its JSX, so the read cannot be in a condition, in another function or in a longer expression than `$use(Name).field`.",
      `Write \`const value = $use(${named});\` as a statement of the component body, and read \`value\` where the call stood.`,
    );
  }
  if (context === undefined || !isIdentifier(context) || second !== undefined) {
    if (declaration !== undefined) failNames(work.components, declaration);
    refuse(
      work,
      call,
      "A call of `$use` whose argument is not the name of a context",
      "The compiler follows the name to the `$context` call it stands for.",
      second === undefined ? "Give it the name alone: declare `export const Name = $context<T>();` at module scope, import it, and write `$use(Name)`." : `Write \`$use(${named})\`, and give the fallback where the context is declared: \`const ${named} = $context(${second.getText()});\`.`,
    );
  }
}

function checkProvider(work: Work, opening: JsxTagged, context: Node): void {
  const tag = jsxTagName(opening);
  if (!isIdentifier(context)) {
    refuse(
      work,
      opening.tagName,
      `The tag \`<${tag}>\`, a provider that is not written \`<Name.Provider>\`,`,
      "The compiler follows the name to the `$context` call it stands for.",
      `Import the context by its own name, \`import { ${context.getText().split(".").at(-1)} } from "…";\`, and write \`<${context.getText().split(".").at(-1)}.Provider value={…}>\`.`,
    );
  }
  for (const attribute of opening.attributes.properties) {
    if (isJsxAttribute(attribute) && jsxAttributeName(attribute) === "value") continue;
    const what = isJsxAttribute(attribute) ? `The \`${jsxAttributeName(attribute)}\` attribute` : "A spread attribute";
    reportForm(
      work,
      attribute,
      `${what} on \`<${tag}>\`, which takes \`value\` and children only,`,
      "A provider writes no element, so there is nothing an attribute could be on.",
      isJsxAttribute(attribute)
        ? `Remove \`${attribute.getText()}\`; if readers need it, make it a field of \`value\`, and if it is for the page, put it on an element inside the provider.`
        : `Write the \`value\` out: \`<${tag} value={…}>\`.`,
    );
  }
  if (findJsxAttribute(opening, "value") === undefined && opening.attributes.properties.every(isJsxAttribute)) {
    reportForm(work, opening.tagName, `\`<${tag}>\` with no \`value\``, "The value is what the components inside it read.", `\`<${tag} value={…}>\` with the value they read. For the fallback of the context, leave the provider out.`);
  }
}

const openingOf = (node: Node): JsxTagged | undefined => (isJsxOpeningElement(node) || isJsxSelfClosingElement(node) ? node : undefined);

export function readContexts(work: Work): void {
  walk(work.input.tree, guarded((node) => {
    const rune = runeOf(node);
    if (rune === "$context") readDeclaration(work, node as CallExpression);
    if (rune === "$use") checkUse(work, node as CallExpression);
    const opening = openingOf(node);
    const context = opening === undefined ? undefined : providedContext(opening);
    if (opening !== undefined && context !== undefined) checkProvider(work, opening, context);
    return undefined;
  }));
}
