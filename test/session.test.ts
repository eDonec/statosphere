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
  type Node,
  runeOf,
  type SourceFile,
  walk,
} from "../src/compiler/ts/nodes.ts";
import { openSession, type Session, startApi } from "../src/compiler/ts/session.ts";
import { writeSite } from "./helpers/site.ts";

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
