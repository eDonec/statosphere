import { cli, dist, engineIn, serve, site } from "./rows-site.mjs";

// usage: rows.mjs <repo> <seed> <count> [slugs], with ENGINE and DEV
const [, , version, seedText, countText, only] = process.argv;
const engine = engineIn(version)[process.env.ENGINE ?? "chromium"];
const rand = ((a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(Number(seedText));
const pick = (list) => list[Math.floor(rand() * list.length)];
const wrappers = (process.env.WRAPPERS ?? "pass,row,rowflt,filter,sort,rowbuild,shut,open,given,slot,renderfn,ctx,ctxc,bctx").split(",");
const leaves = ["text", "attr", "handler", "both", "test", "testboth"];
const exclusive = [["row", "rowflt"], ["shut", "open"], ["given", "given2"], ["ctx", "ctxc"], ["bctx", "bctx0"], ["filter", "sort"]];
const givensFor = { required: ["state", "plain", "inline", "swap"], optional: ["state", "plain", "inline", "swap", "none", "choice"], nullable: ["state", "plain", "inline", "swap", "none", "choice", "null", "choicenull"] };
const givenCode = { state: "(x) => mark + x", plain: "shout", inline: '(x) => "i" + x', swap: "mark.length > 1 ? shout : hush", none: undefined, choice: "n % 2 ? shout : undefined", null: "null", choicenull: "n % 2 ? shout : null" };
const givenFn = { state: (s) => (x) => s.mark + x, plain: () => (x) => `s${x}`, inline: () => (x) => `i${x}`, swap: (s) => (s.mark.length > 1 ? (x) => `s${x}` : (x) => `h${x}`), none: () => null, choice: (s) => (s.n % 2 ? (x) => `s${x}` : null), null: () => null, choicenull: (s) => (s.n % 2 ? (x) => `s${x}` : null) };
const loadCode = { none: "", idle: ' load="idle"', visible: ' load="visible"', interact: ' load="interact"', media: ' load={{ media: "(min-width: 1px)" }}' };
const make = (index) => {
  const depth = 1 + Math.floor(rand() * 3);
  const chain = [];
  for (let i = 0; i < depth; i += 1) {
    let kind = pick(wrappers);
    while (exclusive.some((set) => set.includes(kind) && chain.some((k) => set.includes(k)))) kind = pick(wrappers);
    chain.push(kind);
  }
  const type = pick(["required", "required", "optional", "nullable"]);
  let leaf = pick(leaves);
  if (type === "required" && leaf.startsWith("test")) leaf = "both";
  const ctl = pick(process.env.CTLS?.split(",") ?? ["none", "none", "own", "said", "check"]);
  const load = pick(process.env.LOADS?.split(",") ?? ["none", "none", "none", "idle", "visible", "interact", "media"]);
  const loadAt = load === "none" || load === "interact" || rand() < 0.6 ? -1 : Math.floor(rand() * depth);
  return { index, slug: `c${index}`, chain, type, leaf, given: pick(givensFor[type]), val: pick(["live", "fixed"]), ctl, load, loadAt, early: ctl !== "none" && load === "none" && rand() < (process.env.CTLS ? 0.9 : 0.6) };
};
const source = (c) => {
  const { chain, type, leaf, given, val, ctl = "none", load = "none", loadAt = -1 } = c;
  const said = ctl === "said";
  const fnType = { required: "fn: Fn", optional: "fn?: Fn", nullable: "fn?: Fn | null" }[type];
  const extraT = said ? "; typed: string; onSay: (text: string) => void" : "";
  const extraN = said ? ", typed, onSay" : "";
  const T = `${fnType}; val: string; k: number${extraT}`;
  const props = `{ fn, val, k${extraN} }: { ${T} }`;
  const hand = (fn = "fn", v = "val", k = "k", o = "", say = "onSay") => `fn={${fn}} val={${v}} k={${k}}${said ? ` typed={${o}typed} onSay={${say}}` : ""}`;
  const inPlace = (o) => (type === "required" ? `(x) => ${o}fn(x)` : `(x) => ${o}fn?.(x) ?? "none"`);
  const call = (x) => (type === "required" ? `fn(${x})` : `(fn?.(${x}) ?? "none")`);
  const hasHandler = ["handler", "both", "testboth"].includes(leaf);
  const shown = { text: `<b class="t">{${call(1)}}</b>`, attr: `<b class="t" title={${call(1)}}>a</b>`, handler: "", both: `<b class="t">{${call(1)}}</b>`, test: `<b class="t">{fn ? "has" : "lacks"}</b>`, testboth: `<b class="t">{fn ? "has" : "lacks"}</b>` }[leaf];
  const ctlCode = { none: "", own: '<input class="inp" value={text} onInput={(event) => (text = event.currentTarget.value)} /><em class="x">{text}</em>', said: '<input class="inp" value={typed} onInput={(event) => onSay(event.currentTarget.value)} />', check: '<input class="inp" type="checkbox" checked={on} onChange={(event) => (on = event.currentTarget.checked)} /><em class="x">{on ? "yes" : "no"}</em>' }[ctl];
  const ctlState = { none: "", own: 'let text = $state("");', said: "", check: "let on = $state(false);" }[ctl];
  const leafCode = `function Leaf(${props}) {\n  ${hasHandler ? 'let seen = $state("-");' : ""}${ctlState}\n  return <div class="leafroot">${hasHandler ? `<button type="button" class="leaf" onClick={() => (seen = ${call(2)})}>leaf</button><i class="s">{seen}</i>` : ""}${shown}<u class="v">{val}</u><s class="kk">{String(k)}</s>${ctlCode}</div>;\n}\n`;
  const next = (i) => (i + 1 < chain.length ? `W${i + 1}` : "Leaf");
  const parts = chain.map((kind, i) => {
    const late = loadAt === i ? loadCode[load] : "";
    const inner = `<${next(i)} ${hand()}${late} />`;
    if (kind === "pass") return `function W${i}(${props}) { return <div class="pass">${inner}</div>; }\n`;
    if (kind === "row") return `function W${i}(${props}) {\n  let rows = $state([1]);\n  return <div><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><ul>{rows.map((row) => <li key={row}>${inner}</li>)}</ul></div>;\n}\n`;
    if (kind === "rowflt") return `function W${i}(${props}) {\n  let rows = $state([1, 2]);\n  let odd = $state(false);\n  const shown = $derived(rows.filter((row) => !odd || row % 2 === 1));\n  return <div><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><button type="button" class="flt" onClick={() => (odd = !odd)}>flt</button><ul>{shown.map((row) => <li key={row}>${inner}</li>)}</ul></div>;\n}\n`;
    if (kind === "filter") return `const data${i} = [1, 2, 3];\nfunction W${i}(${props}) {\n  let odd = $state(false);\n  const shown = $derived(data${i}.filter((row) => !odd || row % 2 === 1));\n  return <div><button type="button" class="flt" onClick={() => (odd = !odd)}>flt</button><ul>{shown.map((row) => <li key={row}>${inner}</li>)}</ul></div>;\n}\n`;
    if (kind === "sort") return `const data${i} = [1, 2, 3];\nfunction W${i}(${props}) {\n  let desc = $state(false);\n  const shown = $derived(data${i}.toSorted((a, b) => (desc ? b - a : a - b)));\n  return <div><button type="button" class="flt" onClick={() => (desc = !desc)}>flt</button><ul>{shown.map((row) => <li key={row}>${inner}</li>)}</ul></div>;\n}\n`;
    if (kind === "ctxc") return `const C${i} = $context.live<{ ${T} }>();\nfunction R${i}() {\n  const c = $use(C${i});\n  return <div class="rd"><button type="button" class="k" onClick={() => (c.k += 1)}>k</button><${next(i)} ${hand(inPlace("c."), "c.val", "c.k", "c.", "(text) => c.onSay(text)")}${late} /></div>;\n}\nfunction P${i}({ fn, val${extraN}, children }: { ${fnType}; val: string${extraT}; children?: Children }) {\n  let k = $state(0);\n  return <div class="pv"><C${i}.Provider value={{ k, fn, val${extraN} }}>{children}</C${i}.Provider></div>;\n}\nfunction W${i}({ fn, val${extraN} }: { ${T} }) { return <P${i} fn={fn} val={val}${said ? " typed={typed} onSay={onSay}" : ""}><div class="mid"><R${i} /></div></P${i}>; }\n`;
    if (kind === "rowbuild") return `function W${i}(${props}) { return <ul>{[1, 2].map((row) => <li key={row}>${inner}</li>)}</ul>; }\n`;
    if (kind === "shut" || kind === "open") return `function W${i}(${props}) {\n  let open = $state(${kind === "open"});\n  return <div><button type="button" class="turn" onClick={() => (open = !open)}>turn</button>{open ? <div class="side">${inner}</div> : null}</div>;\n}\n`;
    if (kind === "given") return `function G${i}({ fn, val${extraN}, children }: { ${fnType}; val: string${extraT}; children: (given: { k: number; ${fnType.replace("fn", "textOf")}; shown: string${extraT} }) => Children }) {\n  let k = $state(0);\n  return <div><button type="button" class="k" onClick={() => (k += 1)}>k</button><section>{children({ k, textOf: fn, shown: val${extraN} })}</section></div>;\n}\nfunction W${i}({ fn, val${extraN} }: { ${T} }) { return <G${i} fn={fn} val={val}${said ? " typed={typed} onSay={onSay}" : ""}>{({ k, textOf, shown${extraN} }) => <div class="g"><${next(i)} ${hand("textOf", "shown")}${late} /></div>}</G${i}>; }\n`;
    if (kind === "given2") return `function G${i}({ children }: { children: (given: { k: number }) => Children }) {\n  let k = $state(0);\n  return <div><button type="button" class="k" onClick={() => (k += 1)}>k</button><section>{children({ k })}</section></div>;\n}\nfunction W${i}({ fn, val${extraN} }: { ${T} }) { return <G${i}>{({ k }) => <div class="g">${inner}</div>}</G${i}>; }\n`;
    if (kind === "ctx") return `const C${i} = $context.live<{ ${T} }>();\nfunction R${i}() {\n  const c = $use(C${i});\n  return <div class="rd"><button type="button" class="k" onClick={() => (c.k += 1)}>k</button><${next(i)} ${hand(inPlace("c."), "c.val", "c.k", "c.", "(text) => c.onSay(text)")}${late} /></div>;\n}\nfunction W${i}({ fn, val${extraN} }: { ${T} }) {\n  let k = $state(0);\n  return <div class="pv"><C${i}.Provider value={{ k, fn, val${extraN} }}><R${i} /></C${i}.Provider></div>;\n}\n`;
    if (kind === "bctx" || kind === "bctx0") return `const B${i} = $context<{ ${T} }>();\nfunction R${i}() {\n  const { fn, val, k${extraN} } = $use(B${i});\n  return <div class="rd"><${next(i)} ${kind === "bctx0" ? hand() : hand(inPlace(""), "val", "k", "", "(text) => onSay(text)")}${late} /></div>;\n}\nfunction W${i}(${props}) { return <div class="pv"><B${i}.Provider value={{ fn, val, k${extraN} }}><R${i} /></B${i}.Provider></div>; }\n`;
    return `function W${i}(${props}) { return <Tog render={${kind === "slot" ? '<div class="tog" />' : '(given) => <div class="tog" {...given} />'}}><span class="spot">t</span>${inner}</Tog>; }\n`;
  });
  const hasTog = chain.includes("slot") || chain.includes("renderfn");
  const tog = hasTog ? `type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["div"], "children">;\nfunction Tog({ render, children, ...rest }: { render?: JSX.Element | ((props: Rest) => JSX.Element) } & Rest) {\n  let on = $state(false);\n  return <Slot of={render ?? <div />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;\n}\n` : "";
  const imports = hasTog ? 'import { type Children, Slot } from "statosphere";\n' : chain.some((k) => k.startsWith("given") || k === "ctxc") ? 'import type { Children } from "statosphere";\n' : "";
  const fn = givenCode[given];
  return `${imports}type Fn = (x: number) => string;\nconst shout: Fn = (x) => "s" + x;\nconst hush: Fn = (x) => "h" + x;\nvoid shout; void hush;\n${leafCode}${tog}${parts.reverse().join("")}function App() {\n  let mark = $state("m");\n  let n = $state(0);\n  ${said ? 'let said = $state("v0");' : ""}\n  return <main><button type="button" class="mark" onClick={() => (mark += "b")}>mark</button><button type="button" class="n" onClick={() => (n += 1)}>n</button><i class="app">{mark}{n}${said ? "{said}" : ""}</i><W0 ${fn === undefined ? "" : `fn={${fn}} `}val={${val === "live" ? "mark + n" : '"v"'}} k={n}${said ? " typed={said} onSay={(text) => (said = text.toUpperCase())}" : ""}${loadAt === -1 ? loadCode[load] : ""} /></main>;\n}\nexport default () => <App />;\n`;
};
const model = (c) => {
  const store = new Map();
  const app = { mark: "m", n: 0, said: "v0" };
  const st = (key, first) => (store.has(key) ? store.get(key) : first);
  const render = () => {
    const blank = () => ({ leaves: [], togs: [], inputs: [], buttons: { mark: [], n: [], more: [], flt: [], k: [], turn: [], spot: [], leaf: [] } });
    const out = blank();
    out.buttons.mark.push(() => (app.mark += "b"));
    out.buttons.n.push(() => (app.n += 1));
    const flip = (togs) => { for (const key of togs) store.set(key, !st(key, false)); };
    const walk = (i, ctx, path, togs, o) => {
      if (i === c.chain.length) {
        const key = `${path}:seen`;
        const callAt = (x) => (ctx.F ? ctx.F(x) : "none");
        const hasHandler = ["handler", "both", "testboth"].includes(c.leaf);
        if (hasHandler) o.buttons.leaf.push(() => { store.set(key, callAt(2)); flip(togs); });
        const t = c.leaf === "handler" ? "" : c.leaf.startsWith("test") ? (ctx.F ? "has" : "lacks") : callAt(1);
        const ctl = c.ctl ?? "none";
        if (ctl === "own") o.inputs.push((text) => store.set(`${path}:text`, text));
        if (ctl === "said") o.inputs.push((text) => (app.said = text.toUpperCase()));
        if (ctl === "check") o.inputs.push((_text, early) => { store.set(`${path}:on`, !st(`${path}:on`, false)); if (!early) flip(togs); });
        const x = ctl === "own" ? st(`${path}:text`, "") : ctl === "check" ? (st(`${path}:on`, false) ? "yes" : "no") : "";
        const inp = ctl === "own" ? st(`${path}:text`, "") : ctl === "said" ? app.said : ctl === "check" ? String(st(`${path}:on`, false)) : "";
        o.leaves.push(`t=${t} v=${ctx.val} k=${ctx.k} s=${hasHandler ? st(key, "-") : ""} x=${x} i=${inp}`);
        return;
      }
      const kind = c.chain[i];
      if (kind === "pass" || kind === "bctx0" || (kind === "bctx" && c.type === "required")) walk(i + 1, ctx, `${path}/p`, togs, o);
      else if (kind === "bctx") { const F = ctx.F; walk(i + 1, { ...ctx, F: (x) => (F ? F(x) : "none") }, `${path}/p`, togs, o); }
      else if (kind === "row" || kind === "rowflt") {
        const key = `${path}:rows`;
        const first = kind === "row" ? 1 : 2;
        o.buttons.more.push(() => { store.set(key, st(key, first) + 1); flip(togs); });
        if (kind === "rowflt") o.buttons.flt.push(() => { store.set(`${path}:odd`, !st(`${path}:odd`, false)); flip(togs); });
        for (let r = 1; r <= st(key, first); r += 1) {
          if (kind === "row" || !st(`${path}:odd`, false) || r % 2 === 1) walk(i + 1, ctx, `${path}/r${r}`, togs, o);
          else for (const name of [...store.keys()]) if (name.startsWith(`${path}/r${r}/`) || name.startsWith(`${path}/r${r}:`)) store.delete(name);
        }
      } else if (kind === "filter") {
        o.buttons.flt.push(() => { store.set(`${path}:odd`, !st(`${path}:odd`, false)); flip(togs); });
        for (const r of [1, 2, 3]) walk(i + 1, ctx, `${path}/f${r}`, togs, !st(`${path}:odd`, false) || r % 2 === 1 ? o : blank());
      } else if (kind === "sort") {
        o.buttons.flt.push(() => { store.set(`${path}:desc`, !st(`${path}:desc`, false)); flip(togs); });
        for (const r of st(`${path}:desc`, false) ? [3, 2, 1] : [1, 2, 3]) walk(i + 1, ctx, `${path}/f${r}`, togs, o);
      } else if (kind === "rowbuild") for (const r of [1, 2]) walk(i + 1, ctx, `${path}/b${r}`, togs, o);
      else if (kind === "shut" || kind === "open") {
        const key = `${path}:open`;
        o.buttons.turn.push(() => { store.set(key, !st(key, kind === "open")); flip(togs); });
        if (st(key, kind === "open")) walk(i + 1, ctx, `${path}/o`, togs, o);
      } else if (kind === "given" || kind === "given2" || kind === "ctx" || kind === "ctxc") {
        const key = `${path}:k`;
        o.buttons.k.push(() => { store.set(key, st(key, 0) + 1); flip(togs); });
        const F = ctx.F;
        walk(i + 1, { ...ctx, k: st(key, 0), F: kind.startsWith("ctx") && c.type !== "required" ? (x) => (F ? F(x) : "none") : F }, `${path}/g`, togs, o);
      } else {
        const key = `${path}:on`;
        o.togs.push(String(st(key, false)));
        o.buttons.spot.push(() => flip([...togs, key]));
        walk(i + 1, ctx, `${path}/s`, [...togs, key], o);
      }
    };
    walk(0, { F: givenFn[c.given](app), val: c.val === "live" ? app.mark + app.n : "v", k: app.n }, "", [], out);
    out.app = `${app.mark}${app.n}${c.ctl === "said" ? app.said : ""}`;
    return out;
  };
  return { render };
};
const all = process.env.SPEC ? JSON.parse(process.env.SPEC).map((c, index) => ({ index, slug: `s${index}`, val: "fixed", type: "required", given: "state", leaf: "text", ctl: "none", load: "none", loadAt: -1, early: false, ...c })) : Array.from({ length: Number(countText) }, (_, index) => make(index)).filter((c) => only === undefined || only.split(",").includes(c.slug));
const describe = (c) => `${c.slug} ${c.chain.join(">")} leaf=${c.leaf} ${c.type} fn=${c.given} val=${c.val}${c.ctl !== "none" ? ` ctl=${c.ctl}` : ""}${c.load !== "none" ? ` load=${c.load}@${c.loadAt}` : ""}${c.early ? " early" : ""}`;
const files = Object.fromEntries(all.map((c) => [`src/pages/${c.slug}.tsx`, source(c)]));
if (process.env.SHOW) { console.log(source(all[0])); process.exit(0); }
const refused = new Map();
let root;
for (let round = 0; round < 120; round += 1) {
  root = site(process.env.SITE ?? (process.env.SPEC ? "rhspec" : `rows-${seedText}-${process.pid}`), version, files);
  const built = cli(root, version, "build");
  if (built.code === 0) break;
  const found = [...built.text.matchAll(/(SS\d{4})\s+src\/pages\/([\w-]+)\.tsx:(\d+:\d+)\n\n[^\n]*\n[^\n]*\n\s*([^\n]*)/g)].map(([, code, name, at, message]) => [name, `${code} ${message}`]);
  const render = [...built.text.matchAll(/\(src\/pages\/([\w-]+)\.tsx\) failed: [^\n]*?\d+:\d+: ([^\n]*)/g)].map(([, name, why]) => [name, `RENDER ERROR ${why}`]);
  const twice = /The components .* in src\/pages\/([\w-]+)\.tsx have the same id/.exec(built.text)?.[1];
  if (twice) render.push([twice, "THE SAME ID as another component of the site"]);
  if (found.length + render.length === 0) { throw new Error(built.text.slice(0, 2500)); }
  for (const [name, why] of [...found, ...render]) { if (!refused.has(name)) refused.set(name, why); delete files[`src/pages/${name}.tsx`]; }
}
const dev = process.env.DEV === "1" ? await (async () => { const { startDevServer } = await dist(version, "dev/server.js"); const s = await startDevServer({ root, port: 0, log: () => {} }); await s.ready; return s; })() : undefined;
const server = dev ?? (await serve(root, version));
const base = server.url.endsWith("/") ? server.url : `${server.url}/`;
const settle = dev ? 500 : 0;
const browser = await engine.launch();
let right = 0;
const wrong = [];
for (const c of all) {
  if (refused.has(c.slug)) continue;
  const tab = await browser.newPage();
  // WebKit has no idle callback, and there an idle part waits for two seconds.
  await tab.addInitScript(() => { self.requestIdleCallback ??= (run) => setTimeout(run, 1); });
  const errors = [];
  tab.on("pageerror", ({ message }) => errors.push(message));
  if (c.early) await tab.route("**/_stato/**", async (route) => { await new Promise((done) => setTimeout(done, 800)); await route.continue().catch(() => {}); });
  await tab.goto(`${base}${c.slug}/`, { waitUntil: c.early ? "commit" : "load" });
  const read = () => tab.evaluate(() => { const vis = (el) => !el.closest("[hidden]"); return `${[...document.querySelectorAll(".leafroot")].filter(vis).map((el) => { const t = el.querySelector(".t"); const inp = el.querySelector(".inp"); return `t=${t ? t.title || t.textContent : ""} v=${el.querySelector(".v").textContent} k=${el.querySelector(".kk").textContent} s=${el.querySelector(".s")?.textContent ?? ""} x=${el.querySelector(".x")?.textContent ?? ""} i=${inp ? (inp.type === "checkbox" ? String(inp.checked) : inp.value) : ""}`; }).join(" , ")} || togs ${[...document.querySelectorAll(".tog")].filter(vis).map((el) => el.getAttribute("aria-pressed")).join(",")} || app ${document.querySelector(".app").textContent}`; });
  const m = model(c);
  const local = ((a) => () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; })(c.index * 7919 + Number(seedText));
  const steps = [];
  const started = () => tab.waitForFunction(() => [...document.querySelectorAll("[data-l]")].every((el) => el.dataset.enhanced !== undefined || el.getClientRects().length === 0), undefined, { timeout: 9000 }).catch(() => errors.push("a part with a load never started"));
  const press = async (cls, at, text) => {
    if (!c.early && c.load !== "interact") await started();
    const target = tab.locator(`.${cls}:visible`).nth(at);
    await (cls === "inp" && c.ctl !== "check" ? target.fill(text, { timeout: 3000 }) : target.click({ timeout: 3000 })).catch((error) => errors.push(`no ${cls}#${at}: ${error.message.split("\n")[0]}`));
  };
  if (c.early) {
    await tab.waitForSelector(".app", { timeout: 5000 }).catch(() => {});
    const inputs = m.render().inputs;
    const chosen = c.ctl === "said" ? [Math.floor(local() * inputs.length)] : inputs.map((_, at) => at);
    for (const at of inputs.length ? chosen : []) { steps.push(`early#${at}`); await press("inp", at, `e${at}`); inputs[at](`e${at}`, true); }
    await tab.waitForSelector("main[data-enhanced]", { timeout: 9000 }).catch(() => errors.push("the page never started"));
    await tab.waitForTimeout(450 + settle);
  } else {
    if (c.load !== "interact") await tab.waitForSelector("main[data-enhanced]", { timeout: 9000 }).catch(() => errors.push("the page never started"));
    await tab.waitForTimeout((c.load === "idle" ? 500 : 120) + settle);
  }
  if (c.load === "interact") {
    for (const cls of c.pre ?? Array.from({ length: Math.floor(local() * 3) }, () => (local() < 0.5 ? "mark" : "n"))) { steps.push(`pre-${cls}`); m.render().buttons[cls][0](); await press(cls, 0); await tab.waitForTimeout(30); }
    const inputs = m.render().inputs;
    if (c.pre === undefined && c.ctl !== "none" && c.ctl !== "check" && inputs.length > 0 && local() < 0.6) { steps.push("wake-inp#0"); await press("inp", 0, "w0"); inputs[0]("w0", true); } else if (c.wake !== "none") { steps.push("hover"); await tab.locator("main > :nth-child(4)").hover({ timeout: 3000 }).catch((error) => errors.push(`no hover: ${error.message.split("\n")[0]}`)); }
    await tab.waitForTimeout(c.wake === "none" ? 0 : 400 + settle);
  }
  let bad;
  let turned = false;
  for (let step = 0; step <= 7 && bad === undefined; step += 1) {
    const now = m.render();
    if (step > 0) {
      const options = [...Object.entries(now.buttons).flatMap(([cls, list]) => list.map((run, at) => ({ cls, at, run }))), ...now.inputs.map((run, at) => ({ cls: "inp", at, run: () => run(`x${step}`, false) }))].filter(({ cls }) => !(cls === "turn" && (turned || (c.chain.includes("open") && step < 7))));
      const fixed = c.steps?.[step - 1];
      if (c.steps && fixed === undefined) break;
      const choice = fixed ? options.find(({ cls, at }) => `${cls}#${at}` === fixed) ?? { cls: fixed.split("#")[0], at: Number(fixed.split("#")[1]), run: () => {} } : options[Math.floor(local() * options.length)];
      if (choice.cls === "turn") turned = true;
      steps.push(`${choice.cls}#${choice.at}`);
      choice.run();
      await press(choice.cls, choice.at, `x${step}`);
      await tab.waitForTimeout(35 + (dev ? 30 : 0));
    }
    const after = m.render();
    const want = `${after.leaves.join(" , ")} || togs ${after.togs.join(",")} || app ${after.app}`;
    const got = await read();
    if (got !== want) bad = `after ${steps.join(" ") || "start"}:\n      GOT  ${got}\n      WANT ${want}`;
  }
  if (bad === undefined && errors.length === 0) right += 1;
  else wrong.push({ id: c.slug, what: `${describe(c)} ${bad ?? `steps ${steps.join(" ")}`}${errors.length ? `\n      ERRORS ${[...new Set(errors)].join("; ").slice(0, 400)}` : ""}` });
  await tab.close();
}
await browser.close();
await (dev ? dev.close() : server.close());
const { rmSync } = await import("node:fs");
rmSync(root, { recursive: true, force: true });
const said = `\nRESULT${JSON.stringify({ total: all.length, right, wrong, refused: all.filter((c) => refused.has(c.slug)).map((c) => ({ id: c.slug, what: `${refused.get(c.slug)} | ${describe(c)}` })) })}\n`;
process.stdout.write(said, () => process.exit(0));
