import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { listFiles } from "../src/build/write.ts";
import { emitClient } from "../src/compiler/emit-client/index.ts";
import { renderPage } from "../dist/library/index.js";
import { hole } from "../dist/mount/hole.js";
import { openEmitter } from "./helpers/emit.ts";
import { blocks, buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const withMount = (files: Record<string, string>, mount: boolean): Record<string, string> => ({ ...files, "stato.config.ts": `export default { library: { entries: { index: "src/index.ts" }, mount: ${mount} } };\n` });
const contents = (root: string): Record<string, string> => Object.fromEntries(listFiles(join(root, "dist")).map((path) => [path, readFileSync(join(root, "dist", path), "latin1")]));
const isForMount = (path: string): boolean => /\.mount-[A-Z0-9]{8}\.js$/.test(path);

describe("library: { mount: true }", () => {
  let root: string;
  let plain: Record<string, string>;
  let built: Record<string, string>;
  before(async () => {
    root = writeSite("library-mount", withMount(libraryFiles(blocks), false));
    await buildOk(root);
    plain = contents(root);
    writeSite("library-mount", withMount(libraryFiles(blocks), true));
    await buildOk(root);
    built = contents(root);
  });
  after(() => removeSite("library-mount"));

  test("adds files, and leaves those of a page as they were", () => {
    const { "stato-library.json": before, ...files } = plain;
    const { "stato-library.json": now, ...rest } = built;
    assert.deepEqual(Object.fromEntries(Object.entries(rest).filter(([path]) => !isForMount(path))), files);
    const { mount, ...manifest } = JSON.parse(now as string) as { mount: { frame: string; chunks: Record<string, string> }; components: object };
    assert.deepEqual(manifest, JSON.parse(before as string));
    assert.deepEqual(Object.keys(mount.chunks), Object.keys(manifest.components));
    for (const file of [mount.frame, ...Object.values(mount.chunks)]) assert.ok(isForMount(file) && `_stato/${file}` in rest, file);
  });

  test("no chunk of a mount makes markup from a string", () => {
    for (const [path, text] of Object.entries(built)) if (isForMount(path)) assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML/, path);
  });

  test("writes the same bytes twice", async () => {
    await buildOk(root);
    assert.deepEqual(contents(root), built);
  });

  test("renderPage lists none of its files, and refuses a hole", async () => {
    const { library, module } = await loadLibrary<{ Page: (props: object) => unknown }>(root);
    const { files } = await renderPage(library, module.Page, { title: "a", nodes: [{ type: "Counter", props: { start: 1 } }] }, { assets: "/a/" });
    assert.ok(files.length > 0);
    assert.deepEqual(files.filter(isForMount), []);
    await assert.rejects(renderPage(library, module.Page, { title: "a", nodes: [{ type: "Card", children: [] }], extra: 1 }, { assets: "" }), /option `assets` of renderPage/);
    await assert.rejects(renderPage(library, () => hole("title"), {}, { assets: "/a/" }), /holds the hole `title`\. A hole is a place in an editor/);
  });
});

test("the client code of a mount undoes what it sets up and holds no dev check", () => {
  const emitter = openEmitter("removable-emit", {
    "input.tsx": `
export const cart = $store({ count: 0 });
export function All({ rows }: { rows: { id: string }[] }) {
  let on = $state(false);
  let name = $state("");
  let items = $state(rows);
  $effect(() => {
    const timer = setTimeout(() => console.log(on), 10);
    return () => clearTimeout(timer);
  });
  const wait = async () => {
    await Promise.resolve();
    on = !on;
  };
  return <div hidden={on}><input value={name} onInput={(event) => (name = event.currentTarget.value)} /><button onClick={wait}>{cart.count}</button><ul>{items.map((item) => <li key={item.id}>{item.id}</li>)}</ul></div>;
}
`,
  });
  try {
    const { model, client } = emitter.emit("input.tsx");
    assert.ok(model !== undefined && client !== undefined);
    const source = readFileSync(join(import.meta.dirname, "..", ".tmp", "removable-emit", "input.tsx"), "utf8");
    const { code } = emitClient({ sourceText: source, model: { ...model, components: model.components.map((component) => ({ ...component, removable: true })) } });
    assert.match(code, /^import \{ \$instance \} from "stato:dev";$/m);
    for (const part of ["const $me = $instance();", "$me.bind(", "$run.back(", '"pageshow", $sync, { signal: $stop.signal }', "$stop.abort();", ".delete($flush)", "$u0?.("]) {
      assert.ok(code.includes(part), `${part} is missing in\n${code}`);
    }
    assert.doesNotMatch(code, /\$(find|freeze|keys|loop|same|shown|signal)\(/);
    assert.doesNotMatch(client.code, /\$me|\$stop|\$run/);
  } finally {
    emitter.close();
  }
});
