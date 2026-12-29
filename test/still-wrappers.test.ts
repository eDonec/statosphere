import { deepEqual, doesNotMatch, equal, match, rejects } from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const kit = `
import type { Children } from "statosphere";
type Props = Omit<JSX.IntrinsicElements["button"], "children"> & { render?: JSX.Element; children?: Children };
const Slot = $context<{ children?: Children } | null>(null);
function Offered({ render, children }: { render: JSX.Element; children?: Children }) {
  return <Slot.Provider value={{ children }}>{render}</Slot.Provider>;
}
function Part({ render, children, ...props }: Props) {
  return render ? <Offered render={render}>{children}</Offered> : <button type="button" {...props}>{children}</button>;
}
export function Trigger({ render, ...props }: Props) {
  return <Part data-slot="trigger" render={render} {...props} />;
}
export function Outer(props: Props) {
  return <Trigger {...props} />;
}
export function WithTip() {
  const slot = $use(Slot);
  return <><button type="button">{slot?.children}</button><span popover="manual">About</span></>;
}
export const Plain = ({ title, children }: { title?: string; children?: Children }) => <Row title={title}>{children}</Row>;
const Row = ({ title, children }: { title?: string; children?: Children }) => <li title={title}>{children}</li>;
`;
const still = (body: string): string => `import { ${["Outer", "Plain", "Trigger", "WithTip"].filter((name) => body.includes(`<${name}`)).join(", ")} } from "../kit";\nexport default () => <main>${body}</main>;\n`;
const live = `import { Outer, Plain } from "../kit";
function Live() {
  let at = $state("a");
  return <ul><Outer onClick={() => (at += "b")}>x</Outer><Plain title={at}>x</Plain></ul>;
}
export default () => <main><Live /></main>;
`;

async function built(name: string, first: string, beside?: string): Promise<{ found: string[]; html: string }> {
  const site = `still-wrappers-${name}`;
  const root = writeSite(site, { ...devFiles, "src/kit.tsx": kit, "src/pages/index.tsx": first, ...(beside !== undefined && { "src/pages/live.tsx": beside }) });
  try {
    const { diagnostics } = await build({ root });
    const path = `${root}/dist/index.html`;
    return { found: diagnostics.map(({ code, message }) => `${code} ${message}`), html: existsSync(path) ? readFileSync(path, "utf8") : "" };
  } finally {
    removeSite(site);
  }
}

describe("a component that returns another, in a use that passes nothing", () => {
  const uses: readonly [string, string][] = [
    ["gives several elements", "<Trigger render={<WithTip />}>Team</Trigger>"],
    ["gives several elements, one component further", "<Outer render={<WithTip />}>Team</Outer>"],
    ["gives its own element", "<Outer>Team</Outer>"],
    ["gives the element of another component", "<ul><Plain>Team</Plain></ul>"],
  ];
  for (const [index, [name, body]] of uses.entries()) {
    it(`${name}, as the build wrote it, beside a page that passes a handler and state`, async () => {
      const alone = await built(`${index}`, still(body));
      const both = await built(`${index}-both`, still(body), live);
      deepEqual([alone.found, both.found], [[], []]);
      equal(both.html, alone.html);
      match(both.html, /Team/);
      doesNotMatch(both.html, /<script|data-[co]=/);
    });
  }

  it("stops where a handler has no element to go to, and says so", async () => {
    await rejects(built("handler", live.replace('<Outer onClick', "<Outer render={<WithTip />} onClick").replace("Outer, Plain", "Outer, Plain, WithTip")), /`Trigger` is a live component and returns `<Part>`, which gives something other than one HTML element\.[\s\S]*pass neither in this use/);
  });
});
