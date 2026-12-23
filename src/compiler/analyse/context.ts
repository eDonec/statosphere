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
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  providedContext,
  runeOf,
  walk,
} from "../ts/nodes.ts";
import { ownNodes } from "./components.ts";
import { contextId } from "./ids.ts";
import { rangeOf, refuse, type Work } from "./index.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";

function readDeclaration(work: Work, call: CallExpression): void {
  const live = isLiveContextCall(call);
  const rune = live ? "$context.live" : "$context";
  if (isPropertyAccessExpression(call.expression) && !live) refuse(work, call, `A call of \`${call.expression.getText()}\``, "none");
  const declaration = declarationOf(call);
  const atModuleScope = declaration !== undefined && isSourceFile(declaration.parent.parent.parent);
  if (!atModuleScope || !isIdentifier(declaration.name) || keyword(declaration) !== "const") {
    refuse(work, call, `A call of \`${rune}\` that is not the whole initialiser of a \`const\` at module scope`, "none");
  }
  if (call.arguments.length > (live ? 0 : 1) || call.arguments.some(isSpreadElement)) {
    refuse(work, call, live ? "A call of `$context.live` with an argument" : "A call of `$context` with more than its fallback", "none");
  }
  const name = declaration.name.text;
  work.module.contexts.push({ name, live, id: liveContextId(work, name) ?? "", call: rangeOf(call) });
}

function checkUse(work: Work, call: CallExpression): void {
  const declaration = declarationOf(call);
  const placed = declaration !== undefined && keyword(declaration) === "const" && work.components.some((component) => atTopLevel(component, declaration));
  if (!placed || !isIdentifier(call.expression)) {
    refuse(work, call, "A call of `$use` that is not the whole initialiser of a `const` at the top level of a component", "none");
  }
  const [context, second] = call.arguments;
  if (context === undefined || !isIdentifier(context) || second !== undefined) {
    refuse(work, call, "A call of `$use` whose argument is not the name of a context", "none");
  }
}

function checkProvider(work: Work, opening: JsxTagged, context: Node): void {
  const tag = jsxTagName(opening);
  if (!isIdentifier(context)) refuse(work, opening.tagName, `The tag \`<${tag}>\`, a provider that is not written \`<Name.Provider>\`,`, "none");
  for (const attribute of opening.attributes.properties) {
    if (isJsxAttribute(attribute) && jsxAttributeName(attribute) === "value") continue;
    const what = isJsxAttribute(attribute) ? `The \`${jsxAttributeName(attribute)}\` attribute` : "A spread attribute";
    refuse(work, attribute, `${what} on \`<${tag}>\`, which takes \`value\` and children only,`, "none");
  }
  if (findJsxAttribute(opening, "value") === undefined) refuse(work, opening.tagName, `\`<${tag}>\` with no \`value\``, "none");
}

const openingOf = (node: Node): JsxTagged | undefined => (isJsxOpeningElement(node) || isJsxSelfClosingElement(node) ? node : undefined);

function liveContextId(work: Work, name: string): string | undefined {
  const fact = work.shared.get(name);
  return fact?.kind === "context" && fact.live ? contextId(work.input, fact) : undefined;
}

export function readContexts(work: Work): void {
  walk(work.input.tree, (node) => {
    const rune = runeOf(node);
    if (rune === "$context") readDeclaration(work, node as CallExpression);
    if (rune === "$use") checkUse(work, node as CallExpression);
    const opening = openingOf(node);
    const context = opening === undefined ? undefined : providedContext(opening);
    if (opening !== undefined && context !== undefined) checkProvider(work, opening, context);
    return undefined;
  });
  for (const component of work.components) {
    ownNodes(component.fn, (node) => {
      const opening = openingOf(node);
      const name = opening === undefined ? undefined : providedContext(opening)?.getText();
      const id = name === undefined ? undefined : liveContextId(work, name);
      if (opening !== undefined && name !== undefined && id !== undefined) {
        component.provides.push({ id, name, range: rangeOf(isJsxSelfClosingElement(opening) ? opening : opening.parent) });
      }
      return undefined;
    });
  }
}
