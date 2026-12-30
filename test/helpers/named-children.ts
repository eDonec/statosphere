// Each way the browser may call the only child of a use, with what shows of it once `value` is 2.
export const bodies: Readonly<Record<string, { body: string; later: string }>> = {
  attribute: { body: "return <i title={children(value)}>x</i>;", later: "[2]||x" },
  "attribute and text": { body: "return <i title={children(value)}>{children(value)}</i>;", later: "[2]||[2]" },
  handler: { body: "return <i title={value} onClick={(event) => { event.stopPropagation(); event.currentTarget.lang = children(value); }}>x</i>;", later: "2|[2]|x" },
  "function of its own": { body: "const label = () => children(value); return <i>{label()}</i>;", later: "||[2]" },
  "derived value": { body: "const all = $derived(children(value)); return <i title={all}>{all}{all}</i>;", later: "[2]||[2][2]" },
};

export const given = {
  "a name": "{upper}",
  "a function declaration": "{declared}",
  "a member": "{fmt.low}",
  "a name of the component": "{own}",
  "an import as an attribute": "children={far}",
} as const;

const uses = Object.values(given);
const at = Object.values(bodies).flatMap((_, body) => uses.map((use) => ({ body, use })));
const useOf = ({ body, use }: (typeof at)[number]): string => (use.startsWith("{") ? `<Show${body} value={String(n)}>${use}</Show${body}>` : `<Show${body} value={String(n)} ${use} />`);

export const cases = Object.entries(bodies).flatMap(([name, { later }]) => Object.keys(given).map((use) => ({ name: `${name}, ${use}`, later })));

export const files = {
  "src/far.ts": 'export const far = (value: string): string => "[" + value + "]";\n',
  "src/named.tsx": `import { far } from "./far";
type TextOf = (value: string) => string;
const upper: TextOf = (value) => "[" + value + "]";
function declared(value: string): string { return "[" + value + "]"; }
const fmt = { low: (value: string): string => "[" + value + "]" };
${Object.values(bodies).map(({ body }, index) => `function Show${index}({ value, children }: { value: string; children: TextOf }) { ${body} }`).join("\n")}
export function Shown() { const own = (value: string) => "[" + value + "]"; let n = $state(0); return <section class="shown"><button type="button" onClick={() => (n += 1)}>shown</button>${at.map((one) => `<p>${useOf(one)}</p>`).join("")}</section>; }
export function Late() { const own = (value: string) => "[" + value + "]"; let n = $state(0); return <section class="late"><button type="button" onClick={() => (n += 1)}>late</button>${at.map((one) => `<p>{n > 0 && ${useOf(one)}}</p>`).join("")}</section>; }
`,
  "src/pages/index.tsx": 'import { Late, Shown } from "../named";\nexport default () => <main><Shown /><Late /></main>;\n',
};
