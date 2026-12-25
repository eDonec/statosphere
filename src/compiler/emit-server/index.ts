import { sideOf } from "../analyse/branches.ts";
import type { ClientList, ComponentModel, MarkedElement, ModuleModel, Projection, Range, TagUse } from "../analyse/model.ts";
import { markerOf } from "../analyse/ids.ts";
import { initialOf } from "../analyse/resource.ts";
import { hostNames } from "../analyse/tags.ts";
import { type Diagnostic, location } from "../diagnostics/index.ts";
import { isUrlAttribute, rawTextElements } from "../html-tables.ts";
import { type CopiedRange, createSplice, type Splice } from "../splice.ts";
import {
  type CallExpression,
  type ComponentFunction,
  findJsxAttribute,
  isAwaitExpression,
  isBlock,
  isCallExpression,
  isComponentFunction,
  isExpressionStatement,
  isFunctionLikeDeclaration,
  isIdentifier,
  isImportDeclaration,
  isJsxAttribute,
  isJsxElement,
  isJsxElementLike,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isShorthandPropertyAssignment,
  jsxAttributeName,
  type JsxTagged,
  jsxTagName,
  type Node,
  runeOf,
  type SourceFile,
  significant,
  headImportNames,
  importsTestHelpers,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { writeRowBranch } from "./branches.ts";
import { findHeadTarget } from "./head.ts";
import { emitJsx, type LiveParts, literal, type Piece, positionOf, type ServerEmit, type SideState } from "./jsx.ts";
import { markerParts, ownTest, rootPart } from "./markers.ts";

export interface EmitServerInput {
  file: string;
  sourceText: string;
  tree: SourceFile;
  model: ModuleModel | undefined;
  pageModule?: boolean;
  rootLayout?: boolean;
  treeOf(file: string): SourceFile;
}

export interface EmitServerResult {
  code: string;
  ranges: readonly CopiedRange[];
  diagnostics: readonly Diagnostic[];
}

const data = (island: string | undefined): string => (island === undefined || island === "never" ? "" : `, $data = $island(${literal(island)})`);

const lifecycleRunes: ReadonlySet<string | undefined> = new Set(["$effect", "$client"]);

function fail(source: string, file: string, node: Node, message: string): never {
  throw new Error(`${location(source, file, node.getStart())}: ${message}`);
}

function contextUse(node: Node, tags: readonly TagUse[], headNames: ReadonlySet<string>): string | undefined {
  if (runeOf(node) === "$id") return "`$id()`";
  if (!isJsxOpeningElement(node) && !isJsxSelfClosingElement(node)) return undefined;
  const tag = jsxTagName(node);
  const names = hostNames(tags, node);
  if (names === undefined) return headNames.has(tag) ? `\`<${tag}>\`` : `The component call \`<${tag}>\``;
  if (names[0] !== tag) return `The tag \`<${tag}>\`, held in a variable,`;
  if (findJsxAttribute(node, "use") !== undefined) return "The `use` attribute";
  if (node.attributes.properties.some(isJsxSpreadAttribute)) return `The spread attribute on \`<${tag}>\``;
  for (const property of node.attributes.properties) {
    if (isJsxAttribute(property) && isUrlAttribute(jsxAttributeName(property).toLowerCase(), tag)) {
      return `The URL attribute \`${jsxAttributeName(property)}\` on \`<${tag}>\``;
    }
  }
  if (rawTextElements.has(tag) && isJsxOpeningElement(node) && isJsxElement(node.parent) && significant(node.parent.children).length > 0) {
    return `The text inside \`<${tag}>\``;
  }
  return undefined;
}

function refuseContextOutsideComponents(
  tree: SourceFile,
  source: string,
  file: string,
  components: ReadonlySet<Node>,
  tags: readonly TagUse[],
  headNames: ReadonlySet<string>,
): ReadonlySet<Node> {
  const inTests = new Set<Node>();
  const test = importsTestHelpers(tree);
  walk(tree, (node) => {
    if (components.has(node)) return false;
    if (test && isJsxElementLike(node)) {
      inTests.add(node);
      return false;
    }
    const use = contextUse(node, tags, headNames);
    if (use !== undefined) {
      fail(source, file, node, `${use} needs the render context, so JSX that uses it must be inside a component function.`);
    }
    return undefined;
  });
  return inTests;
}

function awaits(root: Node): boolean {
  let found = false;
  walk(root, (node) => {
    if (isFunctionLikeDeclaration(node)) return false;
    found ||= isAwaitExpression(node);
    return undefined;
  });
  return found;
}

function indentBefore(source: string, offset: number): string | undefined {
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  const lead = source.slice(lineStart, offset);
  return /^[ \t]*$/.test(lead) ? lead : undefined;
}

const isAt = (node: Node, range: Range): boolean => node.getStart() === range.start && node.end === range.end;

function isFoundByMarker({ handlers }: ComponentModel, list: ClientList, marker: number): boolean {
  return handlers.some(({ element }) => element === marker) || (marker !== list.root && sideOf(list, marker) !== marker);
}

function liveParts(model: ModuleModel | undefined, out: Splice, helpers: Set<string>, source: string): LiveParts | undefined {
  const live = model?.components.filter((component) => component.live) ?? [];
  if (live.length === 0) return undefined;
  const roots = new Map<number, ComponentModel>(live.map((component) => [component.root.start, component]));
  const elementsOf = (component: ComponentModel): MarkedElement[] => [...component.elements, ...component.lists.flatMap(({ elements }) => elements)];
  const marked = new Map<number, [ComponentModel, MarkedElement]>(
    live.flatMap((component) =>
      [...component.elements, ...component.lists.flatMap((list) => list.elements.filter(({ marker }) => isFoundByMarker(component, list, marker)))].map(
        (element): [number, [ComponentModel, MarkedElement]] => [element.opening.start, [component, element]],
      ),
    ),
  );
  const bound = live.flatMap((component) => [...component.bindings, ...component.lists.flatMap(({ bindings }) => bindings)]).map(({ expression }) => expression);
  const inRows = live.flatMap(({ lists }) => lists).flatMap(({ conditionals }) => conditionals);
  const ownerAt = (node: Node): ComponentModel | undefined => {
    const at = node.getStart();
    return live.find(({ root }) => root.start <= at && at < root.end);
  };
  const ownerOf = (node: Node): ComponentModel => ownerAt(node) as ComponentModel;
  return {
    after(opening: JsxTagged): readonly Piece[] {
      const at = opening.getStart();
      const root = roots.get(at);
      if (root !== undefined) return rootPart(out, helpers, root, source);
      const found = marked.get(at);
      return found === undefined ? [] : markerParts(out, helpers, found[0], found[1], source);
    },
    skipsHandlers(opening: JsxTagged): boolean {
      const at = opening.getStart();
      return live.some((component) => component.root.start <= at && at < component.root.end);
    },
    own(opening: JsxTagged) {
      const found = marked.get(opening.getStart());
      const passed = found?.[0].bindings.some(({ element, target }) => element === found[1].marker && target.kind === "pass");
      return found === undefined || passed !== true ? undefined : { test: ownTest(found[0]), pieces: markerParts(out, helpers, found[0], found[1], source, "data-o") };
    },
    inRow(opening: JsxTagged) {
      const at = opening.getStart();
      for (const component of live) {
        for (const list of component.lists) {
          const element = list.elements.find((found) => found.opening.start === at);
          const part = list.parts.find(({ marker }) => marker === element?.marker);
          if (element !== undefined && part !== undefined) return { part, mark: marked.has(at) ? markerParts(out, helpers, component, element, source) : [] };
        }
      }
      return undefined;
    },
    rowMark(opening: JsxTagged) {
      const [component, element] = marked.get(opening.getStart()) ?? [];
      if (component === undefined || element === undefined || !component.projections.some((list) => list.component && list.element === element.marker)) return undefined;
      if (component.bindings.some((binding) => binding.element === element.marker && binding.target.kind === "pass")) return undefined;
      return markerParts(out, helpers, component, element, source).slice(0, 1);
    },
    passive: (node: Node) => ownerAt(node)?.passive === true,
    island: (opening: JsxTagged) => (roots.get(opening.getStart())?.island ?? "never") !== "never",
    provided(node: Node): readonly string[] {
      const root = roots.get(node.getStart());
      return root === undefined || !isAt(node, root.root) ? [] : root.channels.filter(({ kind }) => kind === "provider").map(({ name }) => name);
    },
    projection(expression: Node): [Projection, number] | undefined {
      const inner = unwrapAll(expression);
      for (const { projections } of live) {
        const slot = projections.findIndex(({ site }) => isAt(inner, site));
        if (slot !== -1) return [projections[slot] as Projection, slot];
      }
      return undefined;
    },
    clientList: (expression: Node) => live.flatMap(({ lists }) => lists).find(({ site }) => isAt(unwrapAll(expression), site)),
    isRow: (element: Node, side: SideState) =>
      live.some(({ projections, lists }) => projections.some(({ row }) => isAt(element, row)) || (side !== "off" && lists.some(({ row }) => isAt(element, row)))),
    wrapper(expression: Node): readonly Piece[] | undefined {
      const found = marked.get(expression.getStart());
      return found?.[1].wrapper === true ? markerParts(out, helpers, found[0], found[1], source) : undefined;
    },
    branch: (expression: Node) => [...live.flatMap((component) => component.conditionals), ...inRows].find(({ site }) => isAt(expression, site)),
    isInRow: (conditional) => inRows.includes(conditional),
    isBinding: (expression: Node) => bound.some((range) => isAt(expression, range)),
    mark: (marker: number, side: Node) => {
      const component = ownerOf(side);
      return markerParts(out, helpers, component, component.elements.find((element) => element.marker === marker) as MarkedElement, source);
    },
    last: (side: Node) =>
      Math.max(
        ...elementsOf(ownerOf(side)).filter(({ opening }) => side.getStart() <= opening.start && opening.start < side.end).map(({ marker }) => marker),
        ...ownerOf(side).lists.filter(({ site }) => side.getStart() <= site.start && site.start < side.end).map(({ marker }) => marker),
      ),
    markerOf: (marker: number, side: Node) => markerOf(ownerOf(side), marker),
  };
}

export function emitServer(input: EmitServerInput): EmitServerResult {
  const { file, sourceText: source, tree } = input;
  const tags = input.model?.tags ?? [];

  const imports = tree.statements.filter(isImportDeclaration);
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
  const inTests = refuseContextOutsideComponents(tree, source, file, new Set(components), tags, headNames);
  const liveStarts = new Map(input.model?.components.filter((component) => component.live).map((component) => [component.fn.start, component]));
  const usedText = (fn: Node): string => {
    const reflects = liveStarts.get(fn.getStart())?.reflects ?? [];
    return `$ctx.used($file)${reflects.length === 0 ? "" : `, $reflects($ctx, ${reflects.join(", ")})`}`;
  };
  for (const fn of components) {
    const component = liveStarts.get(fn.getStart());
    const island = component?.island;
    const own = component !== undefined && (component.receives.length > 0 || component.inRows) ? ", $own?: string" : "";
    const context = island === undefined ? "$ctx: RenderContext" : `$ctx: RenderContext, $load?: string${own}${data(island)}`;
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
      insert(params.pos, `$props: unknown, ${context}`);
    } else if (source[params.pos - 1] === "(") {
      insert(first.end, `, ${context}`);
    } else {
      insert(first.getStart(), "(");
      insert(first.end, `, ${context})`);
    }
    const body = fn.body;
    if (body === undefined) continue;
    if (!isBlock(body)) {
      usedBodies.add(body);
      continue;
    }
    const open = body.getStart() + 1;
    const statement = body.statements[0];
    const indent = statement === undefined ? undefined : indentBefore(source, statement.getStart());
    insert(open, indent === undefined ? ` ${usedText(fn)};` : `\n${indent}${usedText(fn)};`);
  }

  const lastImport = imports.at(-1);
  if (lastImport === undefined) insert(0, `const $file = ${literal(file)};\n`);
  else insert(lastImport.end, `\nconst $file = ${literal(file)};`);

  const out = createSplice(source);
  const helpers = new Set<string>();
  const live = liveParts(input.model, out, helpers, source);
  const e: ServerEmit = {
    file,
    out,
    helpers,
    diagnostics: [],
    headNames,
    tags,
    headTarget: input.rootLayout === true ? findHeadTarget(tree, tags) : undefined,
    live,
    side: "on",
    treeOf: (path) => (path === file ? tree : input.treeOf(path)),
    emitNode: (node) => emitNode(node),
  };
  if (live !== undefined) e.helpers.add("$c");
  if (input.model?.components.some(({ reflects }) => reflects.length > 0)) e.helpers.add("$reflects");
  if (input.model?.components.some(({ island }) => island !== "never")) e.helpers.add("$island");
  const clientOnly = new Set((input.model?.clientOnlyImports ?? []).map((range) => range.start));

  const writeContext = (call: CallExpression): void => {
    const context = input.model?.contexts.find((found) => isAt(call, found.call));
    e.helpers.add("$x");
    out.insert(`$x(${literal(context?.name ?? "")}, ${context?.id ? literal(context.id) : "undefined"}`);
    for (const argument of call.arguments) {
      out.insert(", ");
      emitNode(argument);
    }
    out.insert(")");
  };

  const plain = (node: Node): (() => void) | undefined => {
    if (isJsxElementLike(node)) {
      if (!inTests.has(node)) return () => emitJsx(e, node);
      return () => {
        e.helpers.add("$j");
        out.insert(`$j(${awaits(node) ? "async " : ""}($ctx: RenderContext) => `);
        emitJsx(e, node);
        out.insert(")");
      };
    }
    const rune = runeOf(node);
    if (rune === "$id") return () => out.insert("$ctx.id()");
    if ((rune === "$state" || rune === "$derived") && isCallExpression(node) && isIdentifier(node.expression)) {
      const argument = node.arguments[0];
      return () => (argument === undefined ? out.insert("undefined") : emitNode(argument));
    }
    if (rune === "$resource" && isCallExpression(node)) {
      const initial = initialOf(node);
      return () => {
        out.insert("{ value: ");
        if (initial === undefined) out.insert("undefined");
        else emitNode(initial);
        out.insert(", loading: false, error: undefined, refresh() {} }");
      };
    }
    if (rune === "$context" && isCallExpression(node)) return () => writeContext(node);
    if (rune === "$use" && isCallExpression(node)) {
      return () => {
        e.helpers.add("$get");
        out.insert("$get($ctx, ");
        for (const argument of node.arguments) emitNode(argument);
        out.insert(`, $file, ${node.getStart()}, ${node.end}, ${positionOf(node)})`);
      };
    }
    if (rune === "$store" && isCallExpression(node)) {
      const { expression } = node;
      return () => {
        e.helpers.add("$store");
        out.insert("$store");
        emitRange(expression.end, node.end, node);
      };
    }
    if (rune === "$ref") return () => out.insert("undefined");
    if (isExpressionStatement(node) && lifecycleRunes.has(runeOf(node.expression))) return () => {};
    if (isImportDeclaration(node) && clientOnly.has(node.getStart())) return () => {};
    return undefined;
  };

  const emitPlain = (node: Node): void => {
    const run = plain(node);
    if (run === undefined) emitRange(node.getStart(), node.end, node);
    else run();
  };

  const bindingInBranch = (node: Node): (() => void) | undefined => {
    if (e.side === "on" || live?.isBinding(node) !== true) return undefined;
    const label = isShorthandPropertyAssignment(node) ? `${node.name.getText()}: ` : "";
    if (e.side === "off") return () => out.insert(`${label}null`);
    return () => {
      out.insert(`${label}$on ? `);
      emitPlain(node);
      out.insert(" : null");
    };
  };

  const rewriteOf = (node: Node): (() => void) | undefined => {
    const conditional = live?.branch(node);
    if (conditional !== undefined) return () => writeRowBranch(e, node, conditional);
    const binding = bindingInBranch(node);
    if (binding !== undefined) return binding;
    if (!usedBodies.has(node)) return plain(node);
    return () => {
      out.insert(`(${usedText(node.parent)}, `);
      emitPlain(node);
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
  if (components.length > 0 || inTests.size > 0) names.push("type RenderContext");
  const header = names.length === 0 ? "" : `import { ${names.join(", ")} } from "statosphere/render";\n`;
  return {
    code: header + body.text,
    ranges: body.ranges.map((range) => ({ ...range, outputStart: range.outputStart + header.length })),
    diagnostics: e.diagnostics,
  };
}
