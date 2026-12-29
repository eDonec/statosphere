import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = `type Word = "a" | "b";
enum Tone { Calm = 1, Loud = 2 }
function Child({ flag, word, held }: { flag?: boolean | string; word?: string | null; held?: boolean }) {
  return <i title={word} data-flag={flag && "a"} hidden={held}>{word ?? "none"}</i>;
}
export function All() {
  let on = $state(false);
  let written: boolean = $state(false);
  let name: string | null = $state(null);
  let size: number | undefined = $state(1);
  let word: Word = $state("a");
  let tone = $state(Tone.Calm);
  let held: { a: number } | null = $state(null);
  const off = $derived(!on);
  return (
    <div>
      <button type="button" onClick={() => { on = !on; written = !written; name = name === null ? "n" : null; size = size === undefined ? 1 : undefined; word = word === "a" ? "b" : "a"; tone = tone === Tone.Calm ? Tone.Loud : Tone.Calm; held = held === null ? { a: 0 } : null; }}>go</button>
      <p><i title={!on && "a"} /><i title={!written && "a"} /><i title={off && "a"} /><i title={name} /><i title={word} /></p>
      <p><i data-shown={!on && "a"} /><i data-tone={tone} /><i data-size={size} /><i data-on={!on} /><i data-length={name && name.length} /></p>
      <p><i aria-hidden={!on} /><i aria-label={!on ? "a" : undefined} /><i hidden={!on} /><button disabled={!on} /><a href={!on && "/#a"} /><a href={name ?? undefined} /></p>
      <p>{on && <b>{word}</b>}{!on && <b>off</b>}{name && <b>{name}</b>}{name !== null ? <b>{name.length}</b> : <b>null</b>}{held && <b>{held.a}</b>}</p>
      <p><b>{on ? "yes" : ""}</b><b>{word === "b" ? "B" : "A"}</b><b>{\`\${on}\`}</b><b>{tone === Tone.Loud ? "loud" : ""}</b></p>
      <p><i class={!on && "a"} /><i class={off && "a"} /><i style={!on && "color: red"} /><i style={{ color: !on && "red", "--size": size }} /><i hidden={!on && "until-found"} /></p>
      <p><Child flag={!on && "x"} word={name} held={!on} /><Child flag={on} word={!on ? "w" : null} /></p>
    </div>
  );
}
export default function Page() {
  return <main><All /></main>;
}
`;

const first = [
  '<i title="a"></i><i title="a"></i><i title="a"></i><i></i><i title="a"></i>',
  '<i data-shown="a"></i><i data-tone="1"></i><i data-size="1"></i><i data-on=""></i><i></i>',
  '<i aria-hidden="true"></i><i aria-label="a"></i><i hidden=""></i><button disabled=""></button><a href="/#a"></a><a></a>',
  "<b>off</b><b>null</b>",
  "<b></b><b>A</b><b>false</b><b></b>",
  '<i class="a"></i><i class="a"></i><i style="color: red;"></i><i style="color: red; --size: 1;"></i><i hidden="until-found"></i>',
  '<i data-flag="a" hidden="">none</i><i title="w">w</i>',
];
const second = [
  '<i></i><i></i><i></i><i title="n"></i><i title="b"></i>',
  '<i></i><i data-tone="2"></i><i></i><i></i><i data-length="1"></i>',
  '<i aria-hidden="false"></i><i></i><i></i><button></button><a></a><a href="n"></a>',
  "<b>b</b><b>n</b><b>1</b><b>0</b>",
  "<b>yes</b><b>B</b><b>true</b><b>loud</b>",
  '<i></i><i></i><i></i><i style=""></i><i></i>',
  '<i title="n">n</i><i data-flag="a">none</i>',
];

for (const kind of ["build", "dev"] as const) {
  test(`every use of a state shows each of its values, not only its first, in a ${kind}`, async ({ page: on }) => {
    const site = `state-types-${kind}-${process.pid}`;
    const errors: string[] = [];
    on.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    try {
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
      await on.goto(server?.url ?? dev?.url ?? "");
      const shown = (): Promise<string[]> =>
        on.locator("main p").evaluateAll((found) =>
          found.map((element) => {
            const copy = element.cloneNode(true) as unknown as { querySelectorAll(css: string): Iterable<{ remove(): void; attributes: Iterable<{ name: string }>; removeAttribute(name: string): void }>; innerHTML: string };
            for (const template of copy.querySelectorAll("template")) template.remove();
            for (const inner of copy.querySelectorAll("*")) {
              for (const { name } of [...inner.attributes]) if (/^data-(.|enhanced)$/.test(name)) inner.removeAttribute(name);
            }
            return copy.innerHTML;
          }),
        );
      const go = on.locator("main button").first();
      const sorted = (lines: readonly string[]): string[] => lines.map((line) => line.replace(/style="([^"]*)"/g, (_, style: string) => `style="${style.replace(/; | |;$/g, (gap) => (gap === "; " ? ";" : ""))}"`).replace(/<\w+( [^>]*)>/g, (tag) => tag.slice(0, -1).split(" ").sort().join(" ")));
      expect(sorted(await shown())).toEqual(sorted(first));
      for (const expected of [second, first, second]) {
        await go.click();
        expect(sorted(await shown())).toEqual(sorted(expected));
      }
      expect(errors).toEqual([]);
    } finally {
      await dev?.close();
      await server?.close();
      removeSite(site);
    }
  });
}
