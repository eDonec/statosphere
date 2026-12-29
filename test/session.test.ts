import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
  isComponentFunction,
  isJsxAttribute,
  isJsxElementLike,
  isLiteralInitialiser,
  isVariableDeclaration,
  mapCallbackOf,
  type Node,
  runeOf,
  SyntaxKind,
  stateInitialiser,
  type SourceFile,
  walk,
} from "../src/compiler/ts/nodes.ts";
import { createQueries, type Type } from "../src/compiler/ts/queries.ts";
import { openSession, type Session, startApi } from "../src/compiler/ts/session.ts";
import { repoRoot, writeSite } from "./helpers/site.ts";

type CreateApi = NonNullable<NonNullable<Parameters<typeof openSession>[1]>["createApi"]>;
type Api = ReturnType<CreateApi>;

const constants = (offset: number): string =>
  Array.from({ length: 50 }, (_, i) => `export const v${i} = ${i + offset};\n`).join("");

const tsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: "es2023",
    lib: ["es2023", "dom"],
    module: "nodenext",
    moduleResolution: "nodenext",
    jsx: "preserve",
    noEmit: true,
    allowImportingTsExtensions: true,
  },
  include: ["src"],
});

function project(name: string): { root: string; config: string; a: string; b: string; c: string } {
  const root = writeSite(`session-${name}`, {
    "tsconfig.json": tsconfig,
    "src/a.ts": "export function answer() {\n  return 42;\n}\n",
    "src/b.ts": 'import { answer } from "./a.ts";\n\nexport const result = answer();\n',
    "src/c.ts": constants(0),
  });
  return {
    root,
    config: join(root, "tsconfig.json"),
    a: join(root, "src", "a.ts"),
    b: join(root, "src", "b.ts"),
    c: join(root, "src", "c.ts"),
  };
}

function nodesWithText(tree: SourceFile, pattern: RegExp): Node[] {
  const found: Node[] = [];
  walk(tree, (node) => {
    if (pattern.test(node.getText(tree))) found.push(node);
  });
  return found;
}

function epipe(): Error {
  return Object.assign(new Error("EPIPE: broken pipe, write"), { code: "EPIPE" });
}

const deadApi = (): Api => ({ createSnapshot: () => { throw epipe(); }, close: () => {} }) as unknown as Api;

function withSession<T>(config: string, run: (session: Session) => T, createApi?: CreateApi): T {
  const session = openSession(config, createApi ? { createApi } : undefined);
  try {
    return run(session);
  } finally {
    session.close();
  }
}

describe("TypeScript session", () => {
  test("files lists the project's files and lib.dom.d.ts", () => {
    const p = project("files");
    withSession(p.config, (session) => {
      const files = session.files();
      for (const file of ["src/a.ts", "src/b.ts", "src/c.ts"]) {
        assert.ok(files.some((f) => f.endsWith(file)), `${file} is listed`);
      }
      assert.ok(files.some((f) => f.endsWith("lib.dom.d.ts")), "lib.dom.d.ts is listed");
    });
  });

  test("tree returns a source file whose text equals the file on disk", () => {
    const p = project("tree");
    withSession(p.config, (session) => {
      assert.equal(session.tree(p.b).text, readFileSync(p.b, "utf8"));
    });
  });

  test("a module no file holds has a tree, and types while it is included, also after an edit, a new file and a restart", async () => {
    const p = project("provided");
    const module = join(p.root, "site:kit");
    const name = join(p.root, "kit.ts");
    let compiler: ChildProcess | undefined;
    const session = openSession(p.config, {
      createApi: (cwd) => {
        const api = startApi(cwd);
        compiler = (api as unknown as { client: { channel: { child: ChildProcess } } }).client.channel.child;
        return api;
      },
    });
    const typeOf = (file: string, text: string): string => {
      const [node] = nodesWithText(session.tree(file), new RegExp(`^${text}$`));
      assert.ok(node);
      return session.types([node]).map((type) => session.typeToString(type)).join();
    };
    const give = (text: string): boolean => session.provide(module, { text, loader: "ts" });
    const text = 'import { answer } from "./src/a.ts";\nexport const given = answer();\n';
    try {
      assert.equal(give(text), true);
      assert.equal(give(text), false);
      assert.equal(session.tree(module).text, text);
      const files = session.files();
      session.include(new Map([[module, name]]));
      assert.equal(typeOf(module, "given"), "number");
      assert.equal(typeOf(p.b, "result"), "number");
      assert.deepEqual([...session.files()].sort(), [...files].sort());

      writeFileSync(p.a, 'export function answer() {\n  return "a";\n}\n');
      session.changed([p.a]);
      assert.equal(typeOf(module, "given"), "string");

      const added = join(p.root, "src", "added.ts");
      writeFileSync(added, "export const answer = (): boolean => true;\n");
      session.changed([], [added]);
      assert.equal(typeOf(added, "answer"), "() => boolean");
      give(text.replace("a.ts", "added.ts"));
      session.include(new Map([[module, name]]));
      assert.equal(typeOf(module, "given"), "boolean");

      assert.ok(compiler);
      compiler.ref();
      const ended = once(compiler, "exit");
      compiler.kill("SIGKILL");
      await ended;
      assert.equal(typeOf(module, "given"), "boolean");

      session.include(new Map([[module, undefined]]));
      assert.match(session.tree(module).text, /added/);
      assert.equal(typeOf(p.b, "result"), "string");
      assert.equal(session.provide(module, undefined), true);
      assert.throws(() => session.tree(module), /is not part of the project/);
    } finally {
      session.close();
    }
  });

  test("types returns one type per node, in order, for 50 nodes in one call", () => {
    const p = project("types");
    withSession(p.config, (session) => {
      const tree = session.tree(p.c);
      const nodes = nodesWithText(tree, /^v\d+$/);
      assert.equal(nodes.length, 50);
      const types = session.types(nodes);
      assert.deepEqual(
        types.map((type) => session.typeToString(type)),
        Array.from({ length: 50 }, (_, i) => String(i)),
      );
    });
  });

  test("after a file is rewritten and changed is called, tree and types are new", () => {
    const p = project("changed");
    withSession(p.config, (session) => {
      session.types(nodesWithText(session.tree(p.c), /^v\d+$/));
      writeFileSync(p.c, constants(100));
      session.changed([p.c]);
      const tree = session.tree(p.c);
      assert.equal(tree.text, constants(100));
      const types = session.types(nodesWithText(tree, /^v\d+$/));
      assert.deepEqual(
        types.map((type) => session.typeToString(type)),
        Array.from({ length: 50 }, (_, i) => String(i + 100)),
      );
    });
  });

  test("a change to an imported function body changes the call's type in an unedited importer", () => {
    const p = project("imported");
    withSession(p.config, (session) => {
      const call = (): string => {
        const [node] = nodesWithText(session.tree(p.b), /^answer\(\)$/);
        assert.ok(node);
        const [type] = session.types([node]);
        assert.ok(type);
        return session.typeToString(type);
      };
      assert.equal(call(), "number");
      writeFileSync(p.a, 'export function answer() {\n  return "forty-two";\n}\n');
      session.changed([p.a]);
      assert.equal(call(), "string");
    });
  });

  test("with a createApi whose first call throws an EPIPE error, the call succeeds", () => {
    const p = project("restart");
    let calls = 0;
    const createApi: CreateApi = (cwd) => (++calls === 1 ? deadApi() : startApi(cwd));
    withSession(
      p.config,
      (session) => {
        const tree = session.tree(p.c);
        assert.equal(tree.text, constants(0));
        assert.equal(session.types(nodesWithText(tree, /^v\d+$/)).length, 50);
      },
      createApi,
    );
    assert.equal(calls, 2);
  });

  test("with a createApi whose calls always throw an EPIPE error, tree throws an error naming the file", () => {
    const p = project("dead");
    withSession(
      p.config,
      (session) => {
        assert.throws(
          () => session.tree(p.b),
          (error: Error) => error.message.includes(p.b),
        );
      },
      deadApi,
    );
  });

  test("close ends the child process", async () => {
    const p = project("close");
    const apis: Api[] = [];
    const session = openSession(p.config, {
      createApi: (cwd) => {
        const api = startApi(cwd);
        apis.push(api);
        return api;
      },
    });
    session.files();
    const [api] = apis;
    assert.ok(api);
    const child = (api as unknown as { client: { channel: { child: ChildProcess } } }).client.channel.child;
    assert.equal(child.exitCode, null);
    session.close();
    if (child.exitCode === null && child.signalCode === null) {
      child.ref();
      await once(child, "exit", { signal: AbortSignal.timeout(10_000) });
    }
    assert.ok(child.exitCode !== null || child.signalCode !== null);
  });
});

describe("syntax helpers", () => {
  const page = [
    "export default function () {",
    '  return <main><Card title="x" /></main>;',
    "}",
    "export function Card(props: { title: string }) {",
    "  let count = $state(0);",
    "  const id = $id();",
    "  const refs = $ref.all();",
    "  const plain = format(count);",
    "  return (",
    "    <>",
    '      <h2 class="t" {...props}>{props.title}</h2>',
    "    </>",
    "  );",
    "}",
    "const Badge = () => <span>b</span>;",
    "const helper = () => 1;",
    "function lower() {",
    "  return <p />;",
    "}",
    "const Pick = function () {",
    "  return Math.random() > 0.5 ? <a /> : <b />;",
    "};",
    "",
  ].join("\n");

  function pageTree(): { session: Session; tree: SourceFile } {
    const root = writeSite("session-nodes", {
      "tsconfig.json": tsconfig,
      "src/page.tsx": page,
    });
    const session = openSession(join(root, "tsconfig.json"));
    return { session, tree: session.tree(join(root, "src", "page.tsx")) };
  }

  function collect(tree: SourceFile, keep: (node: Node) => boolean): Node[] {
    const found: Node[] = [];
    walk(tree, (node) => {
      if (keep(node)) found.push(node);
    });
    return found;
  }

  const markers = ["<main", "<h2", "<span", "<a"];
  const marker = (tree: SourceFile, node: Node): string | undefined =>
    markers.find((m) => node.getText(tree).includes(m));

  test("walk, JSX elements and JSX attributes", () => {
    const { session, tree } = pageTree();
    try {
      assert.equal(collect(tree, isJsxElementLike).length, 8);
      assert.deepEqual(
        collect(tree, isJsxAttribute).map((node) => node.getText(tree)),
        ['title="x"', 'class="t"'],
      );
    } finally {
      session.close();
    }
  });

  test("component functions, with and without the page-module rule", () => {
    const { session, tree } = pageTree();
    try {
      assert.deepEqual(
        collect(tree, (node) => isComponentFunction(node)).map((node) => marker(tree, node)),
        ["<h2", "<span", "<a"],
      );
      assert.deepEqual(
        collect(tree, (node) => isComponentFunction(node, { pageModule: true })).map((node) => marker(tree, node)),
        ["<main", "<h2", "<span", "<a"],
      );
    } finally {
      session.close();
    }
  });

  test("rune calls", () => {
    const { session, tree } = pageTree();
    try {
      assert.deepEqual(
        collect(tree, (node) => runeOf(node) !== undefined).map(runeOf),
        ["$state", "$id", "$ref"],
      );
    } finally {
      session.close();
    }
  });
});

describe("TypeScript session, names and type walks", () => {
  const source = [
    'import { readFileSync } from "node:fs";',
    'import type { Children } from "statosphere";',
    "const top = 1;",
    "enum Colour { Red, Green }",
    "class Box { x = 1 }",
    "interface Deep { a: { b: { c: { d: { e: { f: { g: string } } } } } } }",
    "interface Shapes {",
    "  user: { name: string } | null;",
    "  items: string[];",
    "  pair: [string, number];",
    "  date: Date;",
    "  anything: any;",
    "  unknown: unknown;",
    "  colour: Colour;",
    "  box: Box;",
    "  fn: () => void;",
    "  promise: Promise<number>;",
    "  optional: { note?: string };",
    "  kids: Children;",
    '  literal: "a" | "b";',
    "  count: number;",
    "  flag: boolean;",
    "  maybe: number | null;",
    "  big: bigint;",
    "  deep: Deep;",
    "  missing: string | undefined;",
    "}",
    "export function f(p: Shapes, param: number) {",
    "  const local = param;",
    "  const wrong: string = 5;",
    "  return [p, local, top, readFileSync, document, undeclared, wrong];",
    "}",
    "",
  ].join("\n");

  const namesConfig = JSON.stringify({
    compilerOptions: {
      strict: true,
      target: "es2022",
      lib: ["es2022", "dom"],
      module: "nodenext",
      moduleResolution: "nodenext",
      jsx: "preserve",
      noEmit: true,
      types: ["node"],
      typeRoots: [join(repoRoot, "node_modules", "@types")],
    },
    include: ["src"],
  });

  function names(name: string, text = source): { config: string; file: string } {
    const root = writeSite(`session-${name}`, { "tsconfig.json": namesConfig, "src/a.tsx": text });
    return { config: join(root, "tsconfig.json"), file: join(root, "src", "a.tsx") };
  }

  function returned(session: Session, file: string): Node[] {
    const tree = session.tree(file);
    return ["p", "local", "top", "readFileSync", "document", "undeclared"].map((text) => {
      const found = nodesWithText(tree, new RegExp(`^${text}$`)).at(-1);
      assert.ok(found, text);
      return found;
    });
  }

  function fields(session: Session, file: string): Map<string, Type> {
    const [p] = returned(session, file);
    assert.ok(p);
    const [type] = session.types([p]);
    assert.ok(type);
    return new Map(session.properties(type).members.map((member) => [member.name, member.type]));
  }

  const field = (all: Map<string, Type>, name: string): Type => {
    const type = all.get(name);
    assert.ok(type, name);
    return type;
  };

  test("declarations names the declaring file and kind, with offsets for the own file only", () => {
    const p = names("declarations");
    withSession(p.config, (session) => {
      const sites = session.declarations(returned(session, p.file), p.file);
      const text = session.tree(p.file).text;
      const own = (index: number): string => {
        const site = sites[index]?.[0];
        assert.ok(site?.start !== undefined && site.end !== undefined, `offsets of ${index}`);
        return text.slice(site.start, site.end);
      };
      assert.equal(own(0), "p: Shapes");
      assert.equal(own(1), "local = param");
      assert.equal(own(2), "top = 1");
      assert.equal(own(3), "readFileSync");
      const [dom] = sites[4] ?? [];
      assert.ok(dom?.file.endsWith("lib.dom.d.ts"));
      assert.equal(dom.start, undefined);
      assert.equal(dom.end, undefined);
      assert.deepEqual(sites[5], []);
    });
  });

  test("unionMembers, properties and elementTypes", () => {
    const p = names("walks");
    withSession(p.config, (session) => {
      const all = fields(session, p.file);
      const text = (types: readonly Type[] | undefined): string[] | undefined =>
        types?.map((type) => session.typeToString(type)).sort();
      assert.deepEqual(text(session.unionMembers(field(all, "user"))), ["null", "{ name: string; }"]);
      assert.equal(session.unionMembers(field(all, "items")), undefined);
      assert.deepEqual(text(session.elementTypes(field(all, "items"))), ["string"]);
      assert.deepEqual(text(session.elementTypes(field(all, "pair"))), ["number", "string"]);
      assert.equal(session.elementTypes(field(all, "box")), undefined);
      const box = session.properties(field(all, "box"));
      assert.deepEqual(
        box.members.map((member) => member.name),
        ["x"],
      );
      assert.equal(box.signatures, 0);
      assert.ok(box.declaredIn?.endsWith("/src/a.tsx"));
      assert.equal(session.properties(field(all, "fn")).signatures, 1);
      assert.ok(session.properties(field(all, "date")).declaredIn?.endsWith("lib.es5.d.ts"));
    });
  });

  test("diagnostics lists TypeScript's errors with file, range and code", () => {
    const p = names("diagnostics");
    withSession(p.config, (session) => {
      const text = session.tree(p.file).text;
      const found = session
        .diagnostics()
        .map((d) => [d.code, text.slice(d.start, d.end), d.file.endsWith("src/a.tsx")]);
      assert.deepEqual(found, [
        [2322, "wrong", true],
        [2304, "undeclared", true],
      ]);
    });
  });

  test("each call answers the same after the compiler exits once, and generation rises by one", () => {
    const p = names("restart");
    const plain = withSession(p.config, (session) => ({
      sites: session.declarations(returned(session, p.file), p.file),
      diagnostics: session.diagnostics(),
    }));
    let calls = 0;
    const createApi: CreateApi = (cwd) => (++calls === 1 ? deadApi() : startApi(cwd));
    withSession(
      p.config,
      (session) => {
        assert.equal(session.generation(), 0);
        assert.deepEqual(session.diagnostics(), plain.diagnostics);
        assert.equal(session.generation(), 1);
        assert.deepEqual(session.declarations(returned(session, p.file), p.file), plain.sites);
        assert.equal(session.generation(), 1);
      },
      createApi,
    );
  });

  test("a type walk after the compiler exits asks for the types again", () => {
    const p = names("stale");
    let live: Api | undefined;
    const createApi: CreateApi = (cwd) => {
      live = startApi(cwd);
      return live;
    };
    withSession(
      p.config,
      (session) => {
        const all = fields(session, p.file);
        assert.ok(live);
        const client = (live as unknown as { client: { apiRequest: unknown } }).client;
        client.apiRequest = () => {
          throw epipe();
        };
        assert.throws(() => session.properties(field(all, "deep")), /ask for the types again/);
        assert.equal(session.generation(), 1);
        assert.equal(fields(session, p.file).size, all.size);
      },
      createApi,
    );
  });

  test("queries: the capture verdicts, the shapes and Html", () => {
    const p = names("queries");
    withSession(p.config, (session) => {
      const queries = createQueries(session);
      const all = fields(session, p.file);
      assert.throws(() => queries.serialisable(field(all, "user")), /prime/);
      queries.prime([...all.values()]);
      const verdicts = Object.fromEntries([...all].map(([name, type]) => [name, queries.serialisable(type)]));
      assert.deepEqual(verdicts, {
        user: "yes",
        items: "yes",
        pair: "yes",
        date: "no",
        anything: "unknown",
        unknown: "unknown",
        colour: "yes",
        box: "no",
        fn: "no",
        promise: "promise",
        optional: "yes",
        kids: "html",
        literal: "yes",
        count: "yes",
        flag: "yes",
        maybe: "yes",
        big: "no",
        deep: "yes",
        missing: "no",
      });
      assert.equal(queries.shape(field(all, "literal")), "string");
      assert.equal(queries.shape(field(all, "count")), "number");
      assert.equal(queries.shape(field(all, "flag")), "boolean");
      assert.equal(queries.shape(field(all, "maybe")), "general");
      assert.equal(queries.shape(field(all, "anything")), "general");
      assert.equal(queries.holdsHtml(field(all, "kids")), true);
      assert.equal(queries.holdsHtml(field(all, "anything")), true);
      assert.equal(queries.holdsHtml(field(all, "user")), false);
    });
  });

  test("queries: plain objects made by the helpers of TypeScript", () => {
    const p = names("helpers", `interface Step { text: string; done: boolean }
interface Card { id: string; day: Date; steps: Step[] }
interface Props {
  pick: Pick<Card, "id">[];
  omit: Omit<Card, "day">;
  partial: Partial<Pick<Card, "id">>;
  record: Record<"a" | "b", string>;
  table: Record<string, number>;
  joined: Omit<Card, "day" | "steps"> & { steps: string };
  branded: string & { readonly brand?: "id" };
  late: Pick<Card, "day">;
  dates: Record<string, Date>;
  mixed: { id: string } & { day: Date };
  frozen: Readonly<Date>;
  cards: Omit<Card, "day">[];
  rules: Record<string, { days: { of: number[] }[] }[]>;
  tree: { top: Branch };
  leaf: { on: Branch; date: any };
  grows: Grows<string>;
}
interface Branch { name: string; inner: Branch[] }
interface Grows<T> { value: T; next: Grows<T[]> | null; other: Grows<{ of: T }> | null }
export function f(p: Props, local: number, top: number, readFileSync: number, undeclared: number) {
  return [p, local, top, readFileSync, document, undeclared];
}
`);
    withSession(p.config, (session) => {
      const queries = createQueries(session);
      const all = fields(session, p.file);
      queries.prime([...all.values()]);
      assert.deepEqual(Object.fromEntries([...all].map(([name, type]) => [name, queries.serialisable(type)])), {
        pick: "yes",
        omit: "yes",
        partial: "yes",
        record: "yes",
        table: "yes",
        joined: "yes",
        branded: "yes",
        late: "no",
        dates: "no",
        mixed: "no",
        frozen: "no",
        cards: "yes",
        rules: "yes",
        tree: "no",
        leaf: "unknown",
        grows: "no",
      });
      assert.equal(queries.bounded(field(all, "joined")), false);
      const obstacle = (name: string): readonly [string | undefined, string | undefined] => {
        const found = queries.obstacle(field(all, name));
        return [found?.path, found?.type === undefined ? undefined : session.typeToString(found.type)];
      };
      assert.deepEqual(obstacle("late"), [".day", "Date"]);
      assert.deepEqual(obstacle("dates"), ["[…]", "Date"]);
      assert.deepEqual(obstacle("tree"), [".top.inner[]", undefined]);
      assert.deepEqual(obstacle("grows"), ["", undefined]);
      assert.deepEqual(obstacle("pick"), [undefined, undefined]);
    });
  });

  test("queries drop what they know when the compiler restarts", () => {
    const p = names("queries-restart");
    let live: Api | undefined;
    const createApi: CreateApi = (cwd) => {
      live = startApi(cwd);
      return live;
    };
    withSession(
      p.config,
      (session) => {
        const queries = createQueries(session);
        const before = fields(session, p.file);
        queries.prime([field(before, "user")]);
        assert.equal(queries.serialisable(field(before, "user")), "yes");
        assert.ok(live);
        const client = (live as unknown as { client: { apiRequest: unknown } }).client;
        client.apiRequest = () => {
          throw epipe();
        };
        assert.throws(() => session.properties(field(before, "deep")), /ask for the types again/);
        const after = fields(session, p.file);
        assert.throws(() => queries.serialisable(field(after, "user")), /prime/);
        queries.prime([field(after, "user")]);
        assert.equal(queries.serialisable(field(after, "user")), "yes");
      },
      createApi,
    );
  });

  test("queries drop what they know when a file changes, because the new program numbers its types again", () => {
    const p = names("queries-changed");
    withSession(p.config, (session) => {
      const queries = createQueries(session);
      const before = fields(session, p.file);
      queries.prime([...before.values()]);
      assert.equal(queries.serialisable(field(before, "user")), "yes");
      writeFileSync(p.file, readFileSync(p.file, "utf8").replace("user: { name: string }", "user: { name: () => void }"));
      session.changed([p.file]);
      const after = fields(session, p.file);
      assert.equal(field(after, "user").id, field(before, "user").id);
      queries.prime([field(after, "user")]);
      assert.equal(queries.serialisable(field(after, "user")), "no");
    });
  });
});

describe("syntax helpers for state and loops", () => {
  const source = [
    "export function C(props: { items: string[] }) {",
    "  let a = $state(0);",
    "  let b = $state<string[]>([]);",
    "  const c = $derived(a * 2);",
    "  const d = format(a);",
    "  let e = $state(props.items);",
    '  const literals = [1, -2, "s", `t`, true, null, [1, [2]], { k: 1, "q": [false] }];',
    "  const others = [a, -a, `t$" + "{a}`, [a], { k: a }, { ...props }, undefined, (1)];",
    "  return <ul>{props.items.map((item, i) => <li>{item}{i}</li>)}{props.items.map(format)}{props.items.filter((x) => x)}</ul>;",
    "}",
    "",
  ].join("\n");

  function stateTree(): { session: Session; tree: SourceFile } {
    const root = writeSite("session-state-nodes", { "tsconfig.json": tsconfig, "src/c.tsx": source });
    const session = openSession(join(root, "tsconfig.json"));
    return { session, tree: session.tree(join(root, "src", "c.tsx")) };
  }

  test("stateInitialiser names the rune and its argument", () => {
    const opened = stateTree();
    try {
      const found: (string | undefined)[] = [];
      walk(opened.tree, (node) => {
        if (!isVariableDeclaration(node)) return;
        const state = stateInitialiser(node);
        found.push(state === undefined ? undefined : `${state.rune} ${state.argument?.getText(opened.tree)}`);
      });
      assert.deepEqual(found.slice(0, 5), ["$state 0", "$state []", "$derived a * 2", undefined, "$state props.items"]);
    } finally {
      opened.session.close();
    }
  });

  test("isLiteralInitialiser accepts the literals of the spec and nothing else", () => {
    const opened = stateTree();
    try {
      const elements = (name: string): Node[] => {
        const list = nodesWithText(opened.tree, new RegExp(`^${name} = `)).find(isVariableDeclaration);
        assert.ok(list?.initializer);
        const found: Node[] = [];
        list.initializer.forEachChild((child) => {
          found.push(child);
          return undefined;
        });
        return found;
      };
      assert.deepEqual(
        elements("literals").map(isLiteralInitialiser),
        Array.from({ length: 8 }, () => true),
      );
      assert.deepEqual(
        elements("others").map(isLiteralInitialiser),
        Array.from({ length: 8 }, () => false),
      );
    } finally {
      opened.session.close();
    }
  });

  test("mapCallbackOf finds an inline map callback", () => {
    const opened = stateTree();
    try {
      const found: (string | undefined)[] = [];
      walk(opened.tree, (node) => {
        if (node.kind !== SyntaxKind.CallExpression) return;
        if (!node.getText(opened.tree).startsWith("props.items.")) return;
        const map = mapCallbackOf(node as Parameters<typeof mapCallbackOf>[0]);
        found.push(map === undefined ? undefined : map.parameters.map((parameter) => parameter.name.getText()).join());
      });
      assert.deepEqual(found, ["item,i", undefined, undefined]);
    } finally {
      opened.session.close();
    }
  });
});
