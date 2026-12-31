import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const kit = `type Given = (props: any) => JSX.Element;
export function Able({ children, ...rest }: { children?: JSX.Children; class?: string }) { return <i {...rest}>{children}</i>; }
export function Mid({ children, ...rest }: { children?: JSX.Children; class?: string }) { return <b {...rest}>{children}</b>; }
export function Zed({ children, ...rest }: { children?: JSX.Children; class?: string }) { return <u {...rest}>{children}</u>; }
export function Other({ children, ...rest }: { children?: JSX.Children; class?: string }) { return <s {...rest}>{children}</s>; }
export function Box({ as: Tag = Mid }: { as?: "em" | "div" | Given }) { let n = $state(0); return <Tag class={"n" + n} onClick={() => (n += 1)}>{n}</Tag>; }
export function Pair({ as: Tag = Mid, mark: Mark = Mid }: { as?: "em" | "div" | Given; mark?: Given }) { let n = $state(0); return <Tag class={"n" + n} onClick={() => (n += 1)}><Mark>{n}</Mark></Tag>; }
export function Either({ as: Tag = Mid, plain }: { as?: "em" | "div" | Given; plain?: boolean }) { let n = $state(0); if (plain) return <p onClick={() => (n += 1)}>{n}</p>; return <Tag onClick={() => (n += 1)}>{n}</Tag>; }
`;
const page = (body: string): string => `import { Able, Box, Either, Mid, Other, Pair, Zed } from "../kit.tsx";\nvoid [Able, Box, Either, Mid, Other, Pair, Zed];\nexport default function Page() { return <main>${body}</main>; }\n`;

async function pageOf(name: string, own: string, others: readonly string[]): Promise<Record<string, string>> {
  const files = Object.fromEntries([own, ...others].map((body, index) => [`src/pages/${index === 0 ? "own" : `a${index}`}.tsx`, page(body)]));
  const root = writeSite(name, { ...devFiles, "src/kit.tsx": kit, ...files });
  try {
    const result = await build({ root });
    assert.deepEqual(result.diagnostics.filter(({ severity }) => severity === "error").map(({ message }) => message), []);
    const html = readFileSync(join(root, "dist/own/index.html"), "utf8");
    const found: Record<string, string> = { html };
    const follow = (text: string): void => {
      for (const [file] of text.matchAll(/[\w$.-]+\.js/g)) {
        const path = join(root, "dist/_stato", file);
        if (found[file] !== undefined || !existsSync(path)) continue;
        found[file] = readFileSync(path, "utf8");
        follow(found[file]);
      }
    };
    follow(html);
    return found;
  } finally {
    removeSite(name);
  }
}

const cases: readonly (readonly [string, string, string])[] = [
  ["a component before it", "<Box as={Zed} />", "<Box as={Able} />"],
  ["a component after it", "<Box as={Able} />", "<Box as={Zed} />"],
  ["the name of an element", "<Box as={Able} />", '<Box as="em" />'],
  ["a component between the two of its own", "<Box as={Able} /><Box as={Zed} />", "<Box as={Other} />"],
  ["a pair of tags", "<Pair as={Zed} mark={Zed} />", "<Pair as={Able} mark={Zed} />"],
  ["a tag in the second of two results", "<Either as={Zed} /><Either plain />", "<Either as={Able} />"],
];

// With one form a module is one chunk, and with two it is split, so each site has two from the start.
const first = "<Box as={Mid} /><Pair as={Mid} mark={Mid} /><Either as={Mid} />";

for (const [index, [what, own, other]] of cases.entries()) {
  const name = `form-names-${index}-${process.pid}`;
  test(`a use on another page with ${what} leaves a page and its scripts as they were`, async () => {
    const before = await pageOf(name, own, [first]);
    assert.ok(Object.keys(before).length > 1);
    assert.deepEqual(await pageOf(name, own, [first, other]), before);
  });

  test(`the first other use, with ${what}, leaves the ids of a page as they were`, async () => {
    const idsOf = ({ html = "" }: Record<string, string>): string[] => [...html.matchAll(/ data-[cr]="([^"]*)"/g)].map(([, id = ""]) => id);
    const before = idsOf(await pageOf(name, own, []));
    assert.ok(before.length > 0);
    assert.deepEqual(idsOf(await pageOf(name, own, [other])), before);
  });
}
