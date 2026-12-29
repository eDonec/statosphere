// Each is the object of a `style`, in terms of `n`; `alone` marks one that needs no helper.
export const styles: readonly { name: string; style: string; alone?: true }[] = [
  { name: "a shorthand before a fixed longer name", style: `{ margin: \`\${n}px\`, "margin-top": "3px" }` },
  { name: "a shorthand before a longer name that a prop gives", style: `{ padding: \`\${n}px\`, "padding-left": pad }` },
  { name: "a shorthand before a longer name, both moving", style: `{ margin: \`\${n}px\`, "margin-top": \`\${n * 2}px\` }` },
  { name: "a longer name that comes and goes over a moving shorthand", style: `{ margin: \`\${n}px\`, "margin-top": n % 2 ? "9px" : undefined }` },
  { name: "a longer name that comes and goes over a fixed shorthand", style: `{ padding: "2px", "padding-top": n % 2 ? "9px" : null }` },
  { name: "a longer name that comes and goes over a shorthand that a prop gives", style: `{ padding: pad, "padding-top": n % 2 ? "9px" : null }` },
  { name: "a shorthand that comes and goes", style: `{ margin: n % 2 ? "4px" : false, "margin-top": "3px" }` },
  { name: "a longer name before its shorthand", style: `{ "margin-top": \`\${n}px\`, margin: "3px" }` },
  { name: "a longer name that comes and goes, beside a fixed one", style: `{ margin: "2px", "margin-left": "9px", "margin-top": n % 2 ? "4px" : undefined }` },
  { name: "a longer name that comes and goes, beside one that is always there", style: `{ margin: "2px", "margin-left": \`\${n}px\`, "margin-top": n % 2 ? "4px" : undefined }` },
  { name: "two groups and an entry of its own", style: `{ width: \`\${n + 9}px\`, padding: \`\${n}px\`, "border-top-color": "red", "padding-top": "1px", border: n % 2 ? "1px solid" : undefined }` },
  { name: "three levels of a border", style: `{ border: \`\${n}px solid red\`, "border-top": n % 2 ? "2px dotted blue" : undefined, "border-top-color": n % 3 ? "green" : undefined }` },
  { name: "two shorthands that meet", style: `{ "border-top": \`\${n}px solid red\`, "border-color": "blue" }` },
  { name: "font", style: `{ font: \`\${n + 10}px serif\`, "line-height": "2", "font-weight": n % 2 ? "700" : undefined }` },
  { name: "background", style: `{ background: n % 2 ? "red" : "blue", "background-image": "none", "background-position-x": "4px" }` },
  { name: "inset", style: `{ inset: \`\${n}px\`, left: "auto" }` },
  { name: "gap", style: `{ gap: \`\${n}px\`, "row-gap": "1px" }` },
  { name: "flex", style: `{ flex: n, "flex-basis": "10px" }` },
  { name: "grid", style: `{ grid: \`"a" \${n}px / 1fr\`, "grid-template-columns": "2fr" }` },
  { name: "grid-area", style: `{ "grid-area": \`\${n + 1} / 1\`, "grid-column-end": "4" }` },
  { name: "overflow", style: `{ overflow: n % 2 ? "auto" : "hidden", "overflow-x": "scroll" }` },
  { name: "transition", style: `{ transition: \`opacity \${n}s\`, "transition-delay": "2s" }` },
  { name: "a logical shorthand", style: `{ "margin-inline": \`\${n}px\`, "margin-inline-end": "5px" }` },
  { name: "a side of the page before the same side of the text", style: `{ "margin-left": \`\${n}px\`, "margin-inline-start": "5px" }` },
  { name: "a side of the text before the same side of the page", style: `{ "border-start-start-radius": \`\${n}px\`, "border-top-left-radius": "5px" }` },
  { name: "a width before an inline size", style: `{ width: \`\${n}px\`, "inline-size": "50px" }` },
  { name: "all", style: `{ all: n % 2 ? "unset" : "initial", color: "red" }` },
  { name: "an important shorthand", style: `{ margin: "4px !important", "margin-top": \`\${n}px\` }` },
  { name: "an important longer name", style: `{ margin: \`\${n}px\`, "margin-top": "3px ! important" }` },
  { name: "a shorthand that turns important", style: `{ margin: n % 2 ? "4px !important" : "5px", "margin-top": "3px" }` },
  { name: "a value that is none", style: `{ margin: n % 2 ? "4px" : "nonsense", "margin-top": "3px" }` },
  { name: "a longer name that is empty at times over a fixed shorthand", style: `{ margin: "2px", "margin-top": n % 2 ? "9px" : "" }` },
  { name: "a longer name of a text that may be empty", style: `{ margin: "2px", "margin-top": pad.slice(n * 2) }` },
  { name: "a shorthand that is empty at times", style: `{ margin: n % 2 ? "4px" : "", "margin-top": "3px" }` },
  { name: "a longer name that is always important over a fixed shorthand", style: `{ margin: "2px", "margin-top": \`\${n}px !important\` }` },
  { name: "a longer name that is important at times over a fixed shorthand", style: `{ margin: "2px", "margin-top": n % 2 ? "9px !important" : "4px" }` },
  { name: "a custom property beside them", style: `{ "--gap": \`\${n}px\`, margin: "var(--gap)", "margin-top": \`\${n}px\`, "--late": n % 2 ? "x" : undefined }`, alone: true },
  { name: "a longer name that is always there over a fixed shorthand", style: `{ margin: "2px", "margin-top": \`\${n}px\` }`, alone: true },
  { name: "a longer name with one of two texts over a fixed shorthand", style: `{ margin: "2px", "margin-top": n % 2 ? "9px" : \`\${n}px\` }`, alone: true },
  { name: "names that share nothing", style: `{ border: \`\${n}px solid red\`, "border-radius": "2px", "border-spacing": "1px", overflow: "auto", "overflow-wrap": "anywhere" }`, alone: true },
  { name: "a shorthand after a fixed longer name that it covers", style: `{ "text-decoration-color": "red", "text-underline-offset": \`\${n}px\` }`, alone: true },
];

// What stands beside the entries has to stay in the template of a row or of a side that comes later.
export const beside = (style: string): string => style.replace(/^\{/, "{ \"--beside\": 3,");

export const styleFiles = (only = styles): Record<string, string> => ({
  "src/pages/index.tsx": `${only.map(({ style }, at) => `
function One${at}({ pad }: { pad: string }) {
  let n = $state(0);
  return <button onClick={() => (n = (n + 1) % 5)}><i class="shown" style={${style}}>{n}</i></button>;
}
function Rows${at}({ pad }: { pad: string }) {
  let steps = $state([0, 3]);
  return <div><button onClick={() => (steps = steps.map((n) => (n + 1) % 5))}>all</button><ul>{steps.map((n) => <li key={n}><i class="shown late" style={${beside(style)}}>{n}</i></li>)}</ul></div>;
}
const Part${at} = ({ n, pad }: { n: number; pad: string }) => <p style={${beside(style)}} class="shown late">{n}</p>;
function Parts${at}() {
  let steps = $state([1]);
  return <div><button onClick={() => (steps = steps.length > 3 ? [2] : [...steps.map((n) => (n + 1) % 5), steps.length])}>all</button><ul>{steps.map((n, at) => <li key={at}><Part${at} n={n} pad="7px" /></li>)}</ul></div>;
}
function Late${at}({ pad }: { pad: string }) {
  let n = $state(4);
  return <button onClick={() => (n = (n + 1) % 5)}>{n !== 4 && <i class="shown late" style={${beside(style)}}>{n}</i>}</button>;
}`).join("\n")}
export default function Page() {
  return <html lang="en"><head><title>Order</title></head><body>${only.map((_, at) => `<div id="case${at}"><One${at} pad="7px" /><Rows${at} pad="7px" /><Parts${at} /><Late${at} pad="7px" /></div>`).join("")}</body></html>;
}
`,
});
