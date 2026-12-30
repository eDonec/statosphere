import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { declaredUnder, hiding, type Node } from "../src/compiler/ts/nodes.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { type DevProject, openDev } from "./helpers/dev.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const module = `const Word = ({ text }: { text: string }) => <b>{text}</b>;
export function Shown({ text, wide }: { text: string; wide?: boolean }) {
  const first = text.trim();
  let n = $state(0);
  const press = () => { n += 1; };
  if (wide) return <section onClick={press}>{[1, 2].map((first) => <u>{first}</u>)}<Word text={first} />{n}</section>;
  return <i title={first} onClick={press}>{n}</i>;
}
export default function Page() { return <main><App /></main>; }
function App() {
  let size = $state(1);
  return <div><button onClick={() => (size += 1)}>x</button><Shown text={"a" + size} /><Shown wide text={"b" + size} /></div>;
}
`;

test("what is kept below a node is found again when other nodes are hidden, and when more are", () => {
  const emitter = openEmitter("kept-hidden", { "page.tsx": module });
  try {
    const tree = emitter.session.tree(join(repoRoot, ".tmp/kept-hidden/page.tsx"));
    const shown = tree.statements[1] as Node;
    const [rows, constant] = declaredUnder(shown, "first").toSorted((a, b) => b.getStart() - a.getStart());
    assert.equal(declaredUnder(shown, "first").length, 2);
    const hidden = new Set<Node>([rows?.parent as Node]);
    hiding(hidden, () => {
      assert.deepEqual(declaredUnder(shown, "first"), [constant]);
      hidden.add(constant?.parent as Node);
      assert.deepEqual(declaredUnder(shown, "first"), []);
    });
    assert.equal(declaredUnder(shown, "first").length, 2);
  } finally {
    emitter.close();
  }
});

describe("what is kept for a module that is analysed in several forms", () => {
  const outcome = (name: string, run: (emitter: ReturnType<typeof openEmitter>) => void = () => undefined): string => {
    const emitter = openEmitter(name, { "page.tsx": module });
    try {
      run(emitter);
      const { server, client, model, diagnostics } = emitter.emit("page.tsx");
      return JSON.stringify([server.code, client?.code, model, diagnostics]);
    } finally {
      emitter.close();
    }
  };
  const once = outcome("kept-once");

  test("the module has two forms, and a constant that a further pass derives", () => {
    const [, , { components }, diagnostics] = JSON.parse(once);
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(components.filter(({ name }: { name: string }) => name.startsWith("Shown")).map(({ derived }: { derived: unknown[] }) => derived.length), [1, 1]);
  });

  test("a second analysis of the same tree gives what the first gave", () => {
    assert.equal(outcome("kept-twice", (emitter) => void emitter.emit("page.tsx")), once);
  });

  test("a compiler that is lost at any question to it changes nothing", (t) => {
    let asked = 0;
    let lostAt = Number.POSITIVE_INFINITY;
    const losing = (emitter: ReturnType<typeof openEmitter>): void => {
      const { session } = emitter;
      let generation = 0;
      asked = 0;
      t.mock.method(session, "generation", () => generation);
      for (const method of ["types", "declarations", "properties", "constraints", "unionMembers", "intersectionMembers", "elementTypes"] as const) {
        const ask = session[method].bind(session) as (...given: unknown[]) => unknown;
        t.mock.method(session, method, ((...given: unknown[]) => {
          asked += 1;
          if (asked === lostAt) {
            generation += 1;
            // The session itself asks again, except about a type of the compiler that is lost.
            if (method !== "types" && method !== "declarations") throw new Error("The compiler restarted; ask for the types again.");
          }
          return ask(...given);
        }) as never);
      }
    };
    assert.equal(outcome("kept-lost", losing), once);
    const questions = asked;
    assert.ok(questions > 4);
    for (lostAt = 1; lostAt <= questions; lostAt += 1) assert.equal(outcome("kept-lost", losing), once, `lost at question ${lostAt} of ${questions}`);
  });
});

const still = "export const Word = ({ text }: { text: string }) => <b>{text}</b>;\n";
const live = 'import { Mark } from "./mark";\nexport function Word({ text }: { text: string }) { let n = $state(0); return <b onClick={() => (n += 1)}>{text}{n}<Mark /></b>; }\n';
const site = (words: string): Record<string, string> => ({
  ...devFiles,
  "src/mark.tsx": "export const Mark = () => <i>mark</i>;\n",
  "src/words.tsx": words,
  "src/shell.tsx": 'import { Word } from "./words";\nexport const Shell = ({ text }: { text: string }) => <section><Word text={text} /></section>;\n',
  "src/pages/index.tsx": 'import { Shell } from "../shell";\nexport default () => <main><Shell text="one" /><App /></main>;\nfunction App() { let n = $state(0); return <div><button onClick={() => (n += 1)}>x</button><Shell text={"a" + n} /></div>; }\n',
});

test("an edit in dev to a module that an unchanged one imports gives what a new server gives", async () => {
  const served = async ({ url }: DevProject): Promise<string[]> => {
    const seen = new Set<string>(["/"]);
    const texts: string[] = [];
    for (const path of seen) {
      const text = await (await fetch(new URL(path, url))).text();
      texts.push(text.replaceAll(/\?t=\d+|"server":"[^"]+","version":\d+/g, ""));
      for (const [, found = ""] of text.matchAll(/(?:src=|from\s*|import\s*\(?\s*)"([^"]+)"/g)) {
        const { pathname, search } = new URL(found, new URL(path, url));
        seen.add(pathname + search);
      }
    }
    return texts;
  };
  const fresh = async (words: string): Promise<string[]> => {
    const project = await openDev(writeSite("kept-dev-new", site(words)));
    try {
      return await served(project);
    } finally {
      await project.close();
      removeSite("kept-dev-new");
    }
  };
  const [ofStill, ofLive] = [await fresh(still), await fresh(live)];
  const project = await openDev(writeSite("kept-dev", site(still)));
  try {
    assert.ok(ofLive.length > 4 && ofLive.some((text) => text.includes("$Word")));
    await served(project);
    for (const [words, expected] of [[live, ofLive], [still, ofStill], [live, ofLive]] as const) {
      await project.after(() => project.write("src/words.tsx", words));
      assert.deepEqual(await served(project), expected);
    }
  } finally {
    await project.close();
    removeSite("kept-dev");
  }
});

test("a second build in one process, after an edit to one module, writes what a new process writes", async () => {
  const root = writeSite("kept-builds", site(still));
  const written = (): Record<string, string> =>
    Object.fromEntries(readdirSync(join(root, "dist"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path, readFileSync(path, "utf8")]));
  const inThisProcess = async (): Promise<Record<string, string>> => {
    assert.equal((await build({ root, workers: 1 })).ok, true);
    return written();
  };
  const first = await inThisProcess();
  writeFileSync(join(root, "src/words.tsx"), live);
  const second = await inThisProcess();
  assert.notDeepEqual(second, first);
  for (const folder of ["dist", "node_modules/.cache"]) rmSync(join(root, folder), { recursive: true, force: true });
  const { status, stderr } = spawnSync(process.execPath, [join(repoRoot, "src/cli/main.ts"), "build"], { cwd: root, encoding: "utf8" });
  assert.equal(status, 0, stderr);
  assert.deepEqual(second, written());
  removeSite("kept-builds");
});
