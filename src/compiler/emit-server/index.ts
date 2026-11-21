import type { Diagnostic } from "../diagnostics/index.ts";
import { urlAttributes } from "../html-tables.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import {
  type ComponentFunction,
  type ImportDeclaration,
  isBlock,
  isComponentFunction,
  isHostTag,
  isImportDeclaration,
  isJsxAttribute,
  isJsxElementLike,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isStringLiteral,
  jsxAttributeName,
  jsxTagName,
  type JsxTagged,
  type Node,
  runeOf,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";
import { findHeadTarget, headImportNames } from "./head.ts";
import { emitJsx, literal, type ServerEmit } from "./jsx.ts";

export interface EmitServerInput {
  file: string;
  sourceText: string;
  tree: SourceFile;
  pageModule?: boolean;
  rootLayout?: boolean;
}

export interface EmitServerResult {
  code: string;
  ranges: readonly CopiedRange[];
  diagnostics: readonly Diagnostic[];
}

const reservedAttributes: ReadonlySet<string> = new Set(["key", "ref", "use", "load"]);

function location(source: string, file: string, offset: number): string {
  const before = source.slice(0, offset);
  const line = before.split("\n").length;
  return `${file}:${line}:${offset - before.lastIndexOf("\n")}`;
}

function fail(source: string, file: string, node: Node, message: string): never {
  throw new Error(`${location(source, file, node.getStart())}: ${message}`);
}

function refuse(source: string, file: string, node: Node, what: string): never {
  fail(source, file, node, `${what} arrives in a later milestone; this milestone compiles static components only.`);
}

function contextUse(node: Node, headNames: ReadonlySet<string>): string | undefined {
  if (runeOf(node) === "$id") return "`$id()`";
  if (!isJsxOpeningElement(node) && !isJsxSelfClosingElement(node)) return undefined;
  const tag = jsxTagName(node);
  if (!isHostTag(node)) return headNames.has(tag) ? `\`<${tag}>\`` : `The component call \`<${tag}>\``;
  for (const property of node.attributes.properties) {
    if (isJsxAttribute(property) && urlAttributes.has(jsxAttributeName(property))) {
      return `The URL attribute \`${jsxAttributeName(property)}\` on \`<${tag}>\``;
    }
  }
  return undefined;
}

function refuseContextOutsideComponents(
  tree: SourceFile,
  source: string,
  file: string,
  components: ReadonlySet<Node>,
  headNames: ReadonlySet<string>,
): void {
  walk(tree, (node) => {
    if (components.has(node)) return false;
    const use = contextUse(node, headNames);
    if (use !== undefined) {
      fail(source, file, node, `${use} needs the render context, so JSX that uses it must be inside a component function.`);
    }
    return undefined;
  });
}

function refuseLaterFeatures(tree: SourceFile, source: string, file: string): void {
  walk(tree, (node) => {
    const rune = runeOf(node);
    if (rune !== undefined && rune !== "$id") refuse(source, file, node, `\`${rune}\``);
    if (isJsxAttribute(node) || isJsxSpreadAttribute(node)) {
      const host = isHostTag(node.parent.parent as JsxTagged);
      if (isJsxSpreadAttribute(node)) {
        if (host) refuse(source, file, node, "A spread attribute on an HTML element");
        return undefined;
      }
      const name = jsxAttributeName(node);
      if (reservedAttributes.has(name)) refuse(source, file, node, `The \`${name}\` attribute`);
      if (/^on[A-Z]/.test(name) || (host && /^on/i.test(name))) refuse(source, file, node, `The \`${name}\` handler`);
    }
    return undefined;
  });
}

function importsCss(imports: readonly ImportDeclaration[]): boolean {
  return imports.some((i) => isStringLiteral(i.moduleSpecifier) && i.moduleSpecifier.text.endsWith(".css"));
}

function indentBefore(source: string, offset: number): string | undefined {
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  const lead = source.slice(lineStart, offset);
  return /^[ \t]*$/.test(lead) ? lead : undefined;
}

export function emitServer(input: EmitServerInput): EmitServerResult {
  const { file, sourceText: source, tree } = input;
  refuseLaterFeatures(tree, source, file);

  const imports = tree.statements.filter(isImportDeclaration);
  const usesCss = importsCss(imports);
  const insertions = new Map<number, string[]>();
  const insert = (at: number, text: string): void => {
    const list = insertions.get(at);
    if (list === undefined) insertions.set(at, [text]);
    else list.push(text);
  };
  const usedBodies = new Set<Node>();

  const components: ComponentFunction[] = [];
  walk(tree, (node) => {
    if (isComponentFunction(node, { pageModule: input.pageModule === true })) components.push(node);
    return undefined;
  });
  const headNames = headImportNames(tree);
  refuseContextOutsideComponents(tree, source, file, new Set(components), headNames);
  for (const fn of components) {
    const params = fn.parameters;
    const first = params[0];
    if (first?.dotDotDotToken !== undefined) {
      fail(
        source,
        file,
        first,
        "A component cannot take a rest parameter: its props are its first parameter and the render context its second, so take the props as one object.",
      );
    }
    if (first === undefined) {
      insert(params.pos, "$props: unknown, $ctx: RenderContext");
    } else if (source[params.pos - 1] === "(") {
      insert(first.end, ", $ctx: RenderContext");
    } else {
      insert(first.getStart(), "(");
      insert(first.end, ", $ctx: RenderContext)");
    }
    const body = fn.body;
    if (!usesCss || body === undefined) continue;
    if (!isBlock(body)) {
      usedBodies.add(body);
      continue;
    }
    const open = body.getStart() + 1;
    const statement = body.statements[0];
    const indent = statement === undefined ? undefined : indentBefore(source, statement.getStart());
    insert(open, indent === undefined ? " $ctx.used($file);" : `\n${indent}$ctx.used($file);`);
  }

  const lastImport = imports.at(-1);
  if (lastImport === undefined) insert(0, `const $file = ${literal(file)};\n`);
  else insert(lastImport.end, `\nconst $file = ${literal(file)};`);

  const out = createSplice(source);
  const e: ServerEmit = {
    file,
    out,
    helpers: new Set(),
    diagnostics: [],
    headNames,
    headTarget: input.rootLayout === true ? findHeadTarget(tree) : undefined,
    emitNode: (node) => emitNode(node),
  };

  const plain = (node: Node): (() => void) | undefined => {
    if (isJsxElementLike(node)) return () => emitJsx(e, node);
    if (runeOf(node) === "$id") return () => out.insert("$ctx.id()");
    return undefined;
  };

  const rewriteOf = (node: Node): (() => void) | undefined => {
    if (!usedBodies.has(node)) return plain(node);
    return () => {
      out.insert("($ctx.used($file), ");
      const run = plain(node);
      if (run === undefined) emitRange(node.getStart(), node.end, node);
      else run();
      out.insert(")");
    };
  };

  const emitNode = (node: Node): void => {
    const run = rewriteOf(node);
    if (run === undefined) emitRange(node.getStart(), node.end, node);
    else run();
  };

  const emitRange = (start: number, end: number, root: Node): void => {
    const events: { start: number; end: number; run: () => void }[] = [];
    walk(root, (node) => {
      if (node === root) return undefined;
      const run = rewriteOf(node);
      if (run === undefined) return undefined;
      events.push({ start: node.getStart(), end: node.end, run });
      return false;
    });
    for (const [at, texts] of insertions) {
      if (at < start || at >= end) continue;
      if (events.some((event) => event.start < at && at < event.end)) continue;
      for (const text of texts) events.push({ start: at, end: at, run: () => out.insert(text) });
    }
    events.sort((a, b) => a.start - b.start || a.end - a.start - (b.end - b.start));
    let cursor = start;
    for (const event of events) {
      out.copy(cursor, event.start);
      event.run();
      cursor = event.end;
    }
    out.copy(cursor, end);
  };

  emitRange(0, source.length, tree);
  const body = out.finish();

  const names = [...e.helpers].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (components.length > 0) names.push("type RenderContext");
  const header = names.length === 0 ? "" : `import { ${names.join(", ")} } from "statosphere/render";\n`;
  return {
    code: header + body.text,
    ranges: body.ranges.map((range) => ({ ...range, outputStart: range.outputStart + header.length })),
    diagnostics: e.diagnostics,
  };
}
