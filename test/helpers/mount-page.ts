import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { build as bundle } from "esbuild";
import { libraryFiles, buildOk } from "./library.ts";
import { removeSite, writeSite } from "./site.ts";

export const mountFiles: Readonly<Record<string, string>> = {
  "src/index.ts": `export * from "./live";\nexport * from "./plain";\nexport * from "./shared";\nexport * from "./rows";\nexport * from "./given";\nexport * from "./filled";\n`,
  "src/plain.tsx": `
import logo from "./logo.svg";
import { Counter } from "./live";
import "./plain.css";
type Slot = JSX.Element | string | undefined;
export const Hero = ({ title, look = "light", count, children }: { title?: Slot; look?: string; count?: string; children?: Slot }) => (
  <header class={["hero", look]}>
    <img src={logo} alt="" />
    <h2>{title}</h2>
    {count && <Counter label={count} />}
    <div class="body">{children}</div>
  </header>
);
export const Two = ({ first, second, wrap = false }: { first?: Slot; second?: Slot; wrap?: boolean }) => (
  <div>{wrap ? <section>{first}</section> : first}<hr />{second}</div>
);
export const Many = ({ slots }: { slots: JSX.Element[] }) => <ul>{slots.map((slot) => <li>{slot}</li>)}</ul>;
export const Row = ({ text }: { text: string }) => <tr><td>{text}</td></tr>;
export const Late = async ({ text, ms }: { text: string; ms: number }) => {
  await new Promise((done) => setTimeout(done, ms));
  if (text === "bad") throw new Error("late and bad");
  return <p>{text}</p>;
};
export const Fails = ({ text }: { text: string }) => {
  if (text === "bad") throw new Error("bad text");
  return <p>{text}</p>;
};
export const Ids = () => {
  const id = $id();
  return <label for={id}>x<input id={id} /></label>;
};
export const Quiet = () => <div><noscript><img src="/never.png" alt="" /></noscript><script>{"window.ran = true"}</script></div>;
export const Drawn = ({ src, size }: { src: string; size: string }) => <svg><script href={src}></script><circle r={size} /></svg>;
export const Whole = () => <html><head></head><body></body></html>;
export const InRow = ({ slot }: { slot: JSX.Element }) => <table><tbody><tr>{slot}</tr></tbody></table>;
`,
  "src/plain.css": ".hero { color: rgb(1, 2, 3) }\n",
  "src/logo.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>\n`,
  "src/live.tsx": `
import logo from "./logo.svg";
import mark from "./mark.client";
const log = (what: string) => ((window as never as { log?: string[] }).log ??= []).push(what);
export function Counter({ label, start = 0 }: { label: string; start?: number }) {
  let n = $state(start);
  return <button class="counter" aria-label={label} title={n > 2 ? logo : "low"} onClick={() => n++}>{n}</button>;
}
export function Draft() {
  let text = $state("");
  return <p class="draft"><Typed value={text} onInput={(e) => (text = e.currentTarget.value)} /><output>{text}</output></p>;
}
export function Typed(props: { value?: string; onInput?: (e: InputEvent & { currentTarget: HTMLInputElement }) => void }) {
  return <input {...props} />;
}
export function Reveal({ name }: { name: string }) {
  let open = $state(false);
  let last = $state(name);
  return <section class="fold"><button class="fold-open" onClick={() => { open = !open; last += "!"; }}>{last}</button>{open && <div><Ticker name="folded" /><Note text={last} /></div>}</section>;
}
function Note({ text }: { text: string }) {
  let seen = $state(0);
  return <i class="note" onClick={() => (seen += 1)}>{text.toUpperCase()} {seen}</i>;
}
export function Titled({ text }: { text: string }) {
  let more = $state(text);
  $effect(() => () => log("end titled"));
  return <Pressed text={more} onPress={() => (more += "+")} />;
}
function Pressed({ text, onPress }: { text: string; onPress: () => void }) {
  let times = $state(0);
  $effect(() => () => log("end pressed"));
  return <button class="titled" title={String(times)} onClick={() => { times += 1; onPress(); }}>{text}</button>;
}
export function Ticker({ name }: { name: string }) {
  let n = $state(0);
  let wide = $state(false);
  $effect(() => {
    log("start " + name + " " + String($dev));
    const timer = setInterval(() => log("tick " + name), 10);
    window.addEventListener("ping", () => log("ping " + name));
    const query = matchMedia("(min-width: 500px)");
    wide = query.matches;
    return () => log("end " + name);
  });
  return <p class="ticker" onClick={() => n++}><output>{n}</output><b>{wide ? "wide" : "narrow"}</b></p>;
}
export function Box({ children }: { children?: JSX.Element | string }) {
  let open = $state(false);
  return <section class="box"><button class="toggle" onClick={() => (open = !open)}>{open ? "open" : "shut"}</button><div>{children}</div></section>;
}
export const Marked = ({ text }: { text: string }) => <a class="marked" use={mark.with({ text })}>{text}</a>;
export function Noted({ text }: { text: string }) {
  let n = $state(0);
  $effect(() => () => log("end noted"));
  return <button class="noted" use={mark.with({ text })} onClick={() => (n += 1)}>{n}</button>;
}
export const Lazy = ({ label }: { label: string }) => <div><div style="height: 5000px"></div><Counter label={label} load="visible" /></div>;
export function Fold({ children, start = false }: { children?: JSX.Element | string; start?: boolean }) {
  let open = $state(start);
  return <section class="fold"><button class="unfold" onClick={() => (open = !open)}>{open ? "close" : "open"}</button>{open && <div class="inside">{children}</div>}</section>;
}
`,
  "src/rows.tsx": `
const log = (what: string) => ((window as never as { log?: string[] }).log ??= []).push(what);
function Frame({ tone = "low", children, ...props }: { tone?: string; children?: JSX.Element | string } & JSX.IntrinsicElements["div"]) {
  return <div class="frame" data-tone={tone} {...props}>{children}</div>;
}
function Line({ text, onDrop }: { text: string; onDrop: () => void }) {
  const id = $id();
  const root = $ref<HTMLElement>();
  let open = $state(false);
  $effect(() => {
    root.dataset.text = text;
    log("start " + text);
    return () => log("end " + root.id);
  });
  return <section id={id} ref={root}><button class="open" onClick={() => (open = !open)}>{text}</button>{open ? <i>{text}</i> : <b>shut</b>}<button class="drop" onClick={onDrop}>Drop</button></section>;
}
export function Lines({ start }: { start: string[] }) {
  let names = $state(start);
  let tone = $state("low");
  return (
    <div class="lines">
      <button class="more" onClick={() => { names = ["c", ...names, "d", "e"]; tone = "high"; }}>More</button>
      {names.map((name) => (
        <Frame key={name} tone={tone}>
          <Line text={name} onDrop={() => (names = names.filter((other) => other !== name))} />
          <aside>{[...name].map((letter, at) => <kbd key={at}><Frame tone={letter}>{letter}</Frame></kbd>)}</aside>
        </Frame>
      ))}
    </div>
  );
}
`,
  "src/kept.ts": "export const kept: number[] = [];\nexport const later: number[] = [];\nexport const add = (): void => { later.push(1); };\n",
  "src/filled.tsx": `
import { add, kept, later } from "./kept";
const fill = (to: number[]): void => { to.push(1); };
fill(kept);
export function Filled() {
  let n = $state(0);
  return <button class="filled" onClick={() => { n = kept.length; }}>{n}</button>;
}
export function Changed() {
  let n = $state(5);
  add();
  return <button class="changed" onClick={() => { n = later.length; }}>{n}</button>;
}
`,
  "src/given.tsx": `
function Days({ late }: { late: (day: number) => boolean }) {
  let first = $state(1);
  return <p class="days"><button onClick={() => (first += 1)}>{first}</button><b data-off={late(first)} /></p>;
}
export const Given = ({ last }: { last: number }) => <div class="given"><Days late={(day) => day > last} /></div>;
`,
  "src/mark.client.ts": `
export default (root: HTMLElement, { text }: { text: string }) => {
  const click = () => { root.dataset.clicked = text; };
  root.addEventListener("click", click);
  document.addEventListener("ping", () => { root.dataset.pinged = text; });
  return () => { ((window as never as { log?: string[] }).log ??= []).push("unmark " + text); };
};
`,
  "src/shared.tsx": `
const Tone = $context.live<{ tone: string }>();
export const cart = $store({ count: 0 });
export function ToneBox({ children }: { children?: JSX.Element }) {
  let tone = $state("low");
  return <section class="tones"><button class="louder" onClick={() => (tone = "high")}>louder</button><Tone.Provider value={{ tone }}>{children}</Tone.Provider></section>;
}
export function ToneText() {
  const shared = $use(Tone);
  return <output class="tone">{shared.tone}</output>;
}
export const Toned = () => <ToneBox><ToneText /></ToneBox>;
export const TonedLater = () => <ToneBox><ToneText load="idle" /></ToneBox>;
export function Tones({ look }: { look: string }) {
  return <section class={look}><ToneBox><ToneText /></ToneBox></section>;
}
export function Looks() {
  let look = $state("a");
  return <div onClick={() => (look = "b")}><Tones look={look} /></div>;
}
export const TonesLater = () => <Tones look="a" load="interact" />;
export function Adder() {
  return <button class="adder" onClick={() => cart.count++}>add</button>;
}
export function Shown() {
  return <output class="shown">{cart.count}</output>;
}
const Menu = $context<{ open: boolean; onOpenChange?: (open: boolean) => void }>({ open: false });
function Held({ open, onOpenChange, children }: { open: boolean; onOpenChange?: (open: boolean) => void; children?: JSX.Element }) {
  return <Menu.Provider value={{ open, onOpenChange }}>{children}</Menu.Provider>;
}
function HeldState() {
  const menu = $use(Menu);
  return <i class="held-state">{String(menu.open)}</i>;
}
function HeldButton() {
  const menu = $use(Menu);
  return <button class="held-button" onClick={() => menu.onOpenChange?.(!menu.open)}>toggle</button>;
}
export function Chosen({ note = "" }: { note?: string }) {
  let hits = $state(0);
  return <section class="chosen"><Hint text={\`\${note} \${hits}\`} show={note !== ""} /><Press as={Loud} text={\`press \${hits}\`} onPress={() => (hits += 1)} /><Press text={\`plain \${hits}\`} onPress={() => (hits += 1)} /></section>;
}
function Hint({ text, show }: { text: string; show: boolean }) {
  if (!show) return null;
  return <p class="hint">{text}</p>;
}
type Key = { text: string; onPress: () => void };
const Quietly = ({ text, onPress }: Key) => <button type="button" class="quietly" onClick={onPress}>{text}</button>;
const Loud = ({ text, onPress }: Key) => <b class="loud" onClick={onPress}>{text}</b>;
function Press({ as: Tag = Quietly, ...rest }: { as?: typeof Quietly } & Key) {
  return <Tag {...rest} />;
}
const Picked = $context<{ first: string; note: string }>();
function Choice({ value, defaultValue = "none", note, onPick, children }: { value?: string; defaultValue?: string; note: string; onPick?: (next: string) => void; children?: Children }) {
  const first = value ?? defaultValue;
  return <Picked.Provider value={{ first, note }}>{children}{onPick && <button type="button" class="pick" onClick={() => onPick(first + "!")}>pick</button>}</Picked.Provider>;
}
function PickedShown() {
  const { first, note } = $use(Picked);
  return <i class="picked" title={note}>{first}</i>;
}
export function Chooser({ note }: { note: string }) {
  let value = $state("a");
  return <div><Choice value={value} note={note} onPick={(next) => (value = next)}><PickedShown /></Choice><Choice note={note}><PickedShown /></Choice></div>;
}
export function Holder({ note }: { note: string }) {
  let open = $state(false);
  return <section class="holder"><h3>{note}</h3><Held open={open} onOpenChange={(next) => (open = next)}><b>{note}</b><HeldButton /><HeldState /></Held></section>;
}
`,
};

const kit = `
import * as blocks from "./dist/index.js";
import library from "./dist/stato-library.json";
import { hole, mount } from "statosphere/mount";
const mounts = [];
globalThis.kit = {
  blocks, library, hole, mount, mounts,
  errors: [],
  show: (name, props, element = document.querySelector("#at"), options = {}) => mount(library, element, blocks[name], props, { assets: "/blocks/", ...options }),
};
addEventListener("error", (event) => { globalThis.kit.errors.push(event.message); event.preventDefault(); });
`;

const types: Readonly<Record<string, string>> = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html" };

export interface MountPage {
  url: string;
  close(): Promise<void>;
}

export async function openMountPage(name: string): Promise<MountPage> {
  const root = writeSite(name, libraryFiles({ ...mountFiles, "kit.js": kit, "stato.config.ts": 'export default { library: { entries: { index: "src/index.ts" }, mount: true } };\n' }, "", "@acme/mounted"));
  await buildOk(root);
  const { outputFiles } = await bundle({ entryPoints: [join(root, "kit.js")], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent" });
  const script = outputFiles[0]?.contents ?? new Uint8Array();
  const page = '<!doctype html><title>editor</title><script type="module" src="/kit.js"></script><div id="at"><i>before</i></div><div id="other"></div>';
  const server: Server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://a").pathname);
    try {
      const body = path === "/" ? page : path === "/frame.html" ? '<!doctype html><title>canvas</title><div id="at"></div>' : path === "/kit.js" ? script : path.startsWith("/blocks/") ? readFileSync(join(root, "dist", "_stato", path.slice("/blocks/".length))) : undefined;
      response.writeHead(body === undefined ? 404 : 200, { "Content-Type": types[extname(path)] ?? "text/html", "Content-Security-Policy": "script-src 'self'" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    async close() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      removeSite(name);
    },
  };
}
