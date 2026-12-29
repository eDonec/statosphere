export const parts = `
type Props = { name: string } & JSX.IntrinsicElements["div"];
const offsets = (gap: number): Record<string, string> => ({ "--side": \`\${gap}px\` });

export function After({ name, style, children }: Props) {
  let w = $state(1);
  return <div class={name} style={{ ...(style as object | undefined), "--w": w }}><button type="button" onClick={() => (w += 1)}>{name}</button>{children}</div>;
}

export function Before({ name, style }: Props) {
  let w = $state(1);
  return <div class={name} style={{ "--w": w, color: w > 1 ? "rgb(0, 0, 255)" : undefined, ...(style as object | undefined) }}><button type="button" onClick={() => (w += 1)}>{name}</button></div>;
}

export function Between({ name, gap = 4, style }: Props & { gap?: number }) {
  let w = $state(1);
  return <div class={name} style={{ "--w": w, ...offsets(gap), ...(style as object | undefined), "--last": w }}><button type="button" onClick={() => (w += 1)}>{name}</button></div>;
}

export const Bar = ({ name, value, style }: Props & { value: number }) => <div class={name} style={{ "--value": value, ...(style as object | undefined) }}></div>;

export function Bars() {
  let value = $state(1);
  return <div><button type="button" onClick={() => (value += 1)}>bars</button><Bar name="bar-plain" value={value} /><Bar name="bar-own" value={value} style={{ "--value": 9, color: "rgb(255, 0, 0)" }} /></div>;
}

export function Rows() {
  let rows = $state(["a"]);
  return <div><button type="button" onClick={() => (rows = [...rows, "b"])}>rows</button><ul>{rows.map((row, at) => <li key={row}><Bar name={"row-" + row} value={at} style={{ color: "rgb(255, 0, 0)" }} /></li>)}</ul></div>;
}
`;

export const page = `import { After, Bar, Bars, Before, Between, Rows } from "../parts.tsx";
export default () => (
  <main>
    <After name="after" style={{ "--w": 7, color: "rgb(255, 0, 0)" }} />
    <After name="after-bare" />
    <Before name="before" />
    <Before name="before-own" style={{ "--w": 7, color: "rgb(255, 0, 0)" }} />
    <Before name="before-none" style={{ color: undefined }} />
    <Between name="between" style={{ "--side": "9px" }} />
    <Bar name="fixed" value={3} style={{ color: "rgb(255, 0, 0)" }} />
    <Bars />
    <Rows />
  </main>
);
`;
