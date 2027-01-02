import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type InterfaceDeclaration,
  isInterfaceDeclaration,
  isLiteralTypeNode,
  isParenthesizedTypeNode,
  isPropertySignatureDeclaration,
  isSetAccessorDeclaration,
  isTemplateLiteralTypeNode,
  isTypeAliasDeclaration,
  isTypeReferenceNode,
  isUnionTypeNode,
  type Node,
  type SourceFile,
  SyntaxKind,
  type TypeNode,
} from "../src/compiler/ts/nodes.ts";
import { openSession } from "../src/compiler/ts/session.ts";
import { additions, eventAdditions, eventNames, eventTypes, prefixes, removals, renames, types, unheardEvents, videoEvents } from "./jsx-attribute-exceptions.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const header = [
  "interface Function {",
  "  /**",
  "   * Gives a behaviour its props, which are plain data: `use={copy.with({ text: link })}`.",
  "   *",
  "   * More: `npx statosphere guide effects`.",
  "   */",
  "  with<Props>(this: JSX.Behaviour<Props>, props: NoInfer<Props>): JSX.BehaviourReference;",
  "}",
  "",
  "interface InterestEvent extends Event {",
  "  readonly source: Element | null;",
  "}",
  "",
  "declare namespace JSX {",
  "  type Value = string | number | boolean | null | undefined;",
  "  type Class = Value | readonly Class[] | { readonly [name: string]: boolean | null | undefined };",
  "  type CamelCaseStyle = { readonly [Name in keyof CSSStyleDeclaration as Name extends string ? (Name extends Lowercase<Name> ? never : Name) : never]?: never };",
  "  type Style = string | false | null | ({ readonly [property: string]: string | number | boolean | null | undefined } & CamelCaseStyle);",
  "  type Key = string | number;",
  "  /**",
  "   * When the script of a component or a behaviour is fetched and started.",
  "   *",
  "   * More: `npx statosphere guide effects`.",
  "   */",
  '  type Load = "eager" | "visible" | "idle" | "interact" | { readonly media: string } | { readonly interact: string };',
  "  // biome-ignore lint/suspicious/noConfusingVoidType: a behaviour returns nothing or its cleanup",
  "  type Behaviour<Props = never> = (root: never, props: Props) => void | (() => void);",
  '  type BehaviourReference = import("../../dist/render/behaviour.js").BehaviourReference;',
  "  type Handler<Type = Event, Target = EventTarget | null> = { handle(event: Type & { readonly currentTarget: Target }): void }[\"handle\"];",
  "  type Handlers<Target, Events = HandlerEvents> = {",
  `    [Name in keyof Events & string as Name | \`\${Name}Capture\`]?: Handler<Events[Name], Target>;`,
  "  };",
  '  type Child = import("../../dist/index.js").Children;',
  '  type Element = import("../../dist/render/html.js").Html;',
  "  type ElementType = keyof IntrinsicElements | ((props: never) => Child);",
  "  interface ElementChildrenAttribute {",
  "    children: unknown;",
  "  }",
  "  interface IntrinsicAttributes {",
  "    /**",
  "     * Names a row of a list that follows state, so that it keeps its element when the list changes. It must be unique in the list and is not written to the page.",
  "     *",
  "     * More: `npx statosphere guide lists`.",
  "     */",
  "    key?: Key;",
  "    /**",
  "     * When the script is fetched and started. The HTML is there from the start.",
  "     *",
  '     * - `"eager"`: with the page, as without `load`',
  '     * - `"visible"`: near the window',
  '     * - `"idle"`: when the browser is idle',
  '     * - `"interact"`: on the first hover, focus or touch',
  "     * - `{ interact: id }`: the same, or on the element with that id",
  "     * - `{ media: query }`: when the media query matches",
  "     *",
  "     * A click before the script has come is lost.",
  "     *",
  "     * More: `npx statosphere guide effects`.",
  "     */",
  "    load?: Load;",
  "  }",
  "  interface Reserved {",
  "    children?: Child;",
  "    /**",
  "     * Names a row of a list that follows state, so that it keeps its element when the list changes. It must be unique in the list and is not written to the page.",
  "     *",
  "     * More: `npx statosphere guide lists`.",
  "     */",
  "    key?: Key;",
  "    /**",
  "     * When the script is fetched and started. The HTML is there from the start.",
  "     *",
  '     * - `"eager"`: with the page, as without `load`',
  '     * - `"visible"`: near the window',
  '     * - `"idle"`: when the browser is idle',
  '     * - `"interact"`: on the first hover, focus or touch',
  "     * - `{ interact: id }`: the same, or on the element with that id",
  "     * - `{ media: query }`: when the media query matches",
  "     *",
  "     * A click before the script has come is lost.",
  "     *",
  "     * More: `npx statosphere guide effects`.",
  "     */",
  "    load?: Load;",
  "    /**",
  "     * Puts the element into a `$ref`, or into a `$ref.all` in a loop: `ref={field}`.",
  "     *",
  "     * More: `npx statosphere guide effects`.",
  "     */",
  "    ref?: globalThis.Element | readonly globalThis.Element[];",
  "    /**",
  "     * Runs a behaviour on the element: the default export of a `.client.ts` file, or that with its props, `use={copy.with({ text: link })}`.",
  "     *",
  "     * More: `npx statosphere guide effects`.",
  "     */",
  "    use?: Behaviour | BehaviourReference;",
  `    [data: \`data-\${string}\`]: Value;`,
  "  }",
  "  interface OpenAttributes extends Reserved {",
  "    [attribute: string]: unknown;",
  "  }",
];

interface DomLib {
  interfaces: Map<string, InterfaceDeclaration[]>;
  aliases: Map<string, TypeNode>;
}

function readDomLib(tree: SourceFile): DomLib {
  const interfaces = new Map<string, InterfaceDeclaration[]>();
  const aliases = new Map<string, TypeNode>();
  for (const statement of tree.statements) {
    if (isInterfaceDeclaration(statement)) {
      const name = statement.name.text;
      interfaces.set(name, [...(interfaces.get(name) ?? []), statement]);
    } else if (isTypeAliasDeclaration(statement) && statement.typeParameters === undefined) {
      aliases.set(statement.name.text, statement.type);
    }
  }
  return { interfaces, aliases };
}

function isAttributeType(lib: DomLib, type: TypeNode | undefined, seen: ReadonlySet<string> = new Set()): boolean {
  if (type === undefined) return false;
  switch (type.kind) {
    case SyntaxKind.StringKeyword:
    case SyntaxKind.NumberKeyword:
    case SyntaxKind.BooleanKeyword:
      return true;
  }
  if (isParenthesizedTypeNode(type)) return isAttributeType(lib, type.type, seen);
  if (isTemplateLiteralTypeNode(type)) return true;
  if (isLiteralTypeNode(type)) {
    const kind = type.literal.kind;
    return (
      kind === SyntaxKind.StringLiteral ||
      kind === SyntaxKind.NullKeyword ||
      kind === SyntaxKind.TrueKeyword ||
      kind === SyntaxKind.FalseKeyword
    );
  }
  if (isUnionTypeNode(type)) {
    const members = type.types.filter((member) => !isNullType(member));
    return members.length > 0 && members.every((member) => isAttributeType(lib, member, seen));
  }
  if (isTypeReferenceNode(type) && type.typeArguments === undefined) {
    const name = type.typeName.getText();
    const alias = lib.aliases.get(name);
    return alias !== undefined && !seen.has(name) && isAttributeType(lib, alias, new Set([...seen, name]));
  }
  return false;
}

function isNullType(type: TypeNode): boolean {
  return isLiteralTypeNode(type) && type.literal.kind === SyntaxKind.NullKeyword;
}

function isReadonly(member: Node & { modifiers?: readonly Node[] }): boolean {
  return (member.modifiers ?? []).some((modifier) => modifier.kind === SyntaxKind.ReadonlyKeyword);
}

function attributeName(property: string): string {
  const renamed = renames[property];
  if (renamed !== undefined) return renamed;
  for (const [prefix, replacement] of prefixes) {
    const next = property[prefix.length];
    if (property.startsWith(prefix) && next !== undefined && next >= "A" && next <= "Z") {
      return replacement + property.slice(prefix.length).toLowerCase();
    }
  }
  return property.toLowerCase();
}

function parentsOf(declarations: readonly InterfaceDeclaration[]): string[] {
  const parents: string[] = [];
  for (const declaration of declarations) {
    for (const clause of declaration.heritageClauses ?? []) {
      for (const type of clause.types) {
        if (isTypeReferenceNode(type)) parents.push(type.typeName.getText());
      }
    }
  }
  return parents;
}

function tagsOf(lib: DomLib, map: string): [tag: string, element: string][] {
  const declarations = lib.interfaces.get(map);
  if (declarations === undefined) throw new Error(`lib.dom.d.ts has no ${map}.`);
  const tags: [string, string][] = [];
  for (const declaration of declarations) {
    for (const member of declaration.members) {
      if (!isPropertySignatureDeclaration(member) || member.type === undefined || !isTypeReferenceNode(member.type)) {
        continue;
      }
      tags.push([member.name.getText().replace(/^"(.*)"$/, "$1"), member.type.typeName.getText()]);
    }
  }
  return tags;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function propertyKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
}

function eventsOf(lib: DomLib, map: string): Map<string, string> {
  const events = new Map<string, string>();
  for (const declaration of lib.interfaces.get(map) ?? []) {
    for (const member of declaration.members) {
      if (!isPropertySignatureDeclaration(member) || member.type === undefined) continue;
      events.set(member.name.getText().replace(/^"(.*)"$/, "$1"), member.type.getText());
    }
  }
  if (events.size === 0) throw new Error(`lib.dom.d.ts has no events in ${map}.`);
  return events;
}

const eventInterfaces = [
  { name: "HandlerEvents", base: undefined, maps: ["ElementEventMap", "GlobalEventHandlersEventMap"] },
  { name: "MediaHandlerEvents", base: "HandlerEvents", maps: ["HTMLMediaElementEventMap"] },
  { name: "VideoHandlerEvents", base: "MediaHandlerEvents", maps: ["HTMLVideoElementEventMap"] },
  { name: "CanvasHandlerEvents", base: "HandlerEvents", maps: [] },
];

const eventsOfTag: Readonly<Record<string, string>> = { audio: "MediaHandlerEvents", canvas: "CanvasHandlerEvents", video: "VideoHandlerEvents" };

function generateEvents(lib: DomLib): string[] {
  const names = new Map(eventNames.map((name) => [name.toLowerCase(), name]));
  const found = new Set<string>();
  const members = new Map<string, string[]>(eventInterfaces.map(({ name }) => [name, []]));
  for (const { name, maps } of eventInterfaces) {
    const added = Object.entries(eventAdditions[name] ?? {});
    const known = maps.flatMap((map) => [...eventsOf(lib, map)]);
    const twice = added.find(([event]) => known.some(([other]) => other === event));
    if (twice !== undefined) throw new Error(`The addition of the event ${twice[0]} repeats lib.dom.d.ts.`);
    for (const [event, type] of [...known, ...added]) {
      found.add(event);
      if (unheardEvents.includes(event)) continue;
      const written = names.get(event);
      if (written === undefined) throw new Error(`The exception table has no name for the event ${event}.`);
      members.get(videoEvents.includes(event) ? "VideoHandlerEvents" : name)?.push(`    on${written}: ${eventTypes[event] ?? type};`);
    }
  }
  const stale = [...names.keys(), ...Object.keys(eventTypes), ...unheardEvents, ...videoEvents].filter((event) => !found.has(event));
  if (stale.length > 0) throw new Error(`The exception table no longer matches lib.dom.d.ts: event ${stale.join(", event ")}.`);
  return eventInterfaces.flatMap(({ name, base }) => [
    `  interface ${name}${base === undefined ? "" : ` extends ${base}`} {`,
    ...(members.get(name) ?? []).sort(compare),
    "  }",
  ]);
}

function generate(lib: DomLib): string {
  const own = new Map<string, Map<string, string>>();
  const parents = new Map<string, string[]>();
  const usedRemovals = new Set<string>();
  const usedRenames = new Set<string>();

  const collect = (name: string): void => {
    if (own.has(name)) return;
    const declarations = lib.interfaces.get(name);
    if (declarations === undefined) throw new Error(`lib.dom.d.ts has no interface ${name}.`);
    const attributes = new Map<string, string>();
    own.set(name, attributes);
    parents.set(name, parentsOf(declarations));
    const add = (attribute: string, origin: string): void => {
      if (attributes.has(attribute)) throw new Error(`${origin} gives ${name} a second "${attribute}" attribute.`);
      attributes.set(attribute, types[attribute] ?? "Value");
    };
    for (const declaration of declarations) {
      for (const member of declaration.members) {
        let type: TypeNode | undefined;
        if (isPropertySignatureDeclaration(member) && !isReadonly(member)) type = member.type;
        else if (isSetAccessorDeclaration(member)) type = member.parameters[0]?.type;
        else continue;
        if (!isAttributeType(lib, type)) continue;
        const property = member.name.getText();
        const key = `${name}.${property}`;
        if (removals.includes(key)) {
          usedRemovals.add(key);
          continue;
        }
        if (renames[property] !== undefined) usedRenames.add(property);
        add(attributeName(property), key);
      }
    }
    for (const attribute of additions[name] ?? []) add(attribute, `The addition ${name}.${attribute}`);
    for (const parent of parents.get(name) ?? []) collect(parent);
  };

  const html = tagsOf(lib, "HTMLElementTagNameMap");
  const htmlTags = new Set(html.map(([tag]) => tag));
  const open = [...tagsOf(lib, "SVGElementTagNameMap"), ...tagsOf(lib, "MathMLElementTagNameMap")].filter(([tag]) => !htmlTags.has(tag));
  for (const [, element] of html) collect(element);

  const stale = [
    ...removals.filter((key) => !usedRemovals.has(key)).map((key) => `removal ${key}`),
    ...Object.keys(renames)
      .filter((property) => !usedRenames.has(property))
      .map((property) => `rename ${property}`),
    ...Object.keys(additions)
      .filter((name) => !own.has(name))
      .map((name) => `additions for ${name}`),
    ...Object.keys(types)
      .filter((attribute) => ![...own.values()].some((attributes) => attributes.has(attribute)))
      .map((attribute) => `type for ${attribute}`),
  ];
  if (stale.length > 0) throw new Error(`The exception table no longer matches lib.dom.d.ts: ${stale.join(", ")}.`);

  const effective = new Map<string, string[]>();
  const bearersOf = (name: string): string[] => {
    const known = effective.get(name);
    if (known !== undefined) return known;
    const result = (own.get(name)?.size ?? 0) > 0 ? [name] : unique((parents.get(name) ?? []).flatMap(bearersOf));
    effective.set(name, result);
    return result;
  };
  const typeName = (name: string): string => (name.endsWith("Attributes") ? name : `${name}Attributes`);

  const lines = [...header, ...generateEvents(lib)];
  for (const name of [...own.keys()].sort(compare)) {
    const attributes = own.get(name);
    if (attributes === undefined || attributes.size === 0) continue;
    const bases = unique((parents.get(name) ?? []).flatMap(bearersOf)).map(typeName);
    lines.push(`  interface ${typeName(name)} extends ${(bases.length > 0 ? bases : ["Reserved"]).join(", ")} {`);
    for (const attribute of [...attributes.keys()].sort(compare)) {
      lines.push(`    ${propertyKey(attribute)}?: ${attributes.get(attribute)};`);
    }
    lines.push("  }");
  }
  const handlers = (tag: string, element: string): string => {
    const events = eventsOfTag[tag];
    return `Handlers<${element}${events === undefined ? "" : `, ${events}`}>`;
  };
  const entries: [string, string][] = [
    ...html.map(([tag, element]): [string, string] => {
      const bearers = bearersOf(element).map(typeName);
      return [tag, [...(bearers.length > 0 ? bearers : ["Reserved"]), handlers(tag, element)].join(" & ")];
    }),
    ...open.map(([tag, element]): [string, string] => [tag, `OpenAttributes & ${handlers(tag, element)}`]),
  ];
  lines.push("  interface IntrinsicElements {");
  for (const [tag, type] of entries.sort(([a], [b]) => compare(a, b))) lines.push(`    ${propertyKey(tag)}: ${type};`);
  lines.push("  }", "}", "");
  return lines.join("\n");
}

function unique(names: readonly string[]): string[] {
  return [...new Set(names)];
}

function generateFromSession(): string {
  const project = mkdtempSync(join(tmpdir(), "statosphere-jsx-types-"));
  try {
    writeFileSync(
      join(project, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { lib: ["esnext", "dom"], types: [], noEmit: true }, files: ["empty.ts"] }),
    );
    writeFileSync(join(project, "empty.ts"), "export {};\n");
    const session = openSession(join(project, "tsconfig.json"));
    try {
      const file = session.files().find((name) => name.endsWith("/lib.dom.d.ts"));
      if (file === undefined) throw new Error("The TypeScript session has no lib.dom.d.ts.");
      return generate(readDomLib(session.tree(file)));
    } finally {
      session.close();
    }
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

const output = resolve(process.argv[2] ?? join(repoRoot, "src", "types", "jsx.d.ts"));
const text = generateFromSession();
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, text);
