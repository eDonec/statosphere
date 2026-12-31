import type { ResolvedConfig } from "../config/define.ts";
import { isPlace } from "../render/tokens.ts";
import { byCodeUnit } from "../router/routes.ts";

export type LoadConfig = ResolvedConfig["load"];

function importName(index: number): string {
  const letter = String.fromCharCode(97 + (index % 26));
  return index < 26 ? letter : `${letter}${Math.floor(index / 26)}`;
}

function scriptString(text: string): string {
  return JSON.stringify(text).replaceAll("<", "\\u003c");
}

interface Forms {
  branches: boolean;
  holds: boolean;
  nested: boolean;
  isStatic: boolean;
  isFetched: boolean;
  // The script that fetches the attach function of a component, for the name of its id in the script.
  fetched(id: string): string;
}

// Where a behaviour stands around components in a side or a row, what the browser makes later is written first, and starts after that.
const holding = 'V={},T=(f,r)=>{let n;r.$h=V.l&&(g=>n=V.l.push(()=>T(g,r)));try{f(r);n||(r.dataset.enhanced="")}catch(e){reportError(e)}},';
const release = ";if(m===1){const l=V.l;V.l=0;l.map(f=>f())}";
const watching = (holds: boolean): string => `new MutationObserver(${holds ? "()=>G(1)" : "G"}).observe(document,{childList:true,subtree:true});`;

const touches = '"pointerenter","focusin","touchstart"';

// Starts a root when it or the element `id` is used. The element is looked up at each event, because it may come later, and at the start it may be in use already.
const watched = `Z=new Set,Y=(z,w)=>[z[0],document.getElementById(z[1])].some(b=>b&&w(b))&&(Z.delete(z),z[2]()),`;
const listen = `[${touches}].map(t=>document.addEventListener(t,e=>Z.forEach(z=>Y(z,b=>b.contains(e.target))),1));`;
const byTrigger = (id: string, isGiven: string, start: string): string => `(z=>{Z.add(z);${isGiven}&&Y(z,b=>b.matches(":hover,:focus-within"))})([r,${id},()=>${start}])`;

const strategies: readonly { name: string; code(load: LoadConfig): string }[] = [
  {
    name: "visible",
    code: ({ visibleMargin }) =>
      `Q("[data-l^=v]",r=>new IntersectionObserver((s,o)=>s.some(e=>e.isIntersecting)&&F(r,o.disconnect()),{rootMargin:${scriptString(visibleMargin)}}).observe(r));`,
  },
  {
    name: "idle",
    code: ({ idleTimeout }) => `Q("[data-l^=id]",r=>(self.requestIdleCallback||(f=>setTimeout(f,${idleTimeout})))(()=>F(r),{timeout:${idleTimeout}}));`,
  },
  {
    name: "interact",
    code: () => `Q("[data-l^=in]",r=>(n=>[${touches}].map(t=>r.addEventListener(t,()=>n=n||F(r),{once:1})))());`,
  },
  {
    // A page with one of these uses it for both forms.
    name: "interact-by",
    code: () => `Q("[data-l^=in]",r=>${byTrigger("r.dataset.l.slice(9)", "r.dataset.l[8]", "F(r)")});`,
  },
  {
    name: "media",
    code: () => 'Q("[data-l^=m]",r=>(q=>(q.onchange=()=>q.matches&&F(r,q.onchange=0))())(matchMedia(r.dataset.l.slice(6))));',
  },
];

const blocksOf = (loads: ReadonlySet<string>, load: LoadConfig): string[] =>
  strategies.filter(({ name }) => loads.has(name) && !(name === "interact" && loads.has("interact-by"))).map(({ code }) => code(load));

// A page where a behaviour is on the root of a component. `u` tells the behaviour of a root from its component, P holds the starts of components that are still fetched, and X the roots whose two parts share one trigger, since the browser does not say which of two would come first.
function sharedEntry(
  loads: ReadonlySet<string>,
  { visibleMargin, idleTimeout }: LoadConfig,
  { branches, holds, nested, isStatic, isFetched, fetched: fetch }: Forms,
): string {
  const again = branches || nested;
  const waits: string[] = [];
  if (loads.has("visible")) {
    waits.push(`l=="visible"?new IntersectionObserver((s,o)=>s.some(e=>e.isIntersecting)&&(o.disconnect(),g()),{rootMargin:${scriptString(visibleMargin)}}).observe(r):`);
  }
  if (loads.has("idle")) waits.push(`l=="idle"?(self.requestIdleCallback||(f=>setTimeout(f,${idleTimeout})))(g,{timeout:${idleTimeout}}):`);
  if (loads.has("interact-by")) waits.push(`l&&l[0]=="i"&&l[1]=="n"?${byTrigger("l.slice(9)", "l[8]", "o()")}:`);
  else if (loads.has("interact")) waits.push(`l=="interact"?[${touches}].map(t=>r.addEventListener(t,g,{once:true})):`);
  if (loads.has("media")) waits.push("l?(q=>(q.onchange=()=>q.matches&&(q.onchange=null,g()))())(matchMedia(l.slice(6))):");
  const imported = fetch("i");
  const later = nested ? "M[i]" : isStatic ? `M[i]||${imported}` : imported;
  const fetched = nested ? "await Promise.all([J(i),...k.map(J)]);" : "";
  return [
    holds ? holding : "",
    "P=new WeakMap,X=new WeakSet,",
    loads.has("interact-by") ? watched : "",
    again ? "S=[new WeakSet,new WeakSet]," : "",
    nested
      ? `${waiting}J=async i=>{try{M[i]||=${imported}}catch(e){reportError(e)}},${inside}`
      : "",
    `A=(f,r,u)=>{${branches ? "if(!r.isConnected)return X.delete(r),S[u].delete(r);" : ""}const d=r.dataset,p=d.p,s=v=>v==null?delete d.p:d.p=v;try{u&&s(r.getAttribute("data-p-"+d.u));${holds ? `${nested ? "f&&" : ""}(u?f(r,r.$h=0):T(f,r))` : `${nested ? "f&&" : ""}f(r);u||(d.enhanced="")`}}catch(e){reportError(e)}u&&s(p)${nested ? ";u||(d.l||d.w)&&G(E.add(r))" : ""}},`,
    `F=(r,u)=>{const i=u?r.dataset.u:r.dataset.c,w=u&&P.get(r)${nested ? ',k=u?[]:I(r).flatMap(k=>[k.dataset.c,!k.getAttribute("data-l-"+k.dataset.u)&&k.dataset.u]).filter(i=>i&&!M[i])' : ""};${isStatic || nested ? `if(M[i]&&!w${nested ? "&&!k[0]" : ""})return A(M[i],r,u);` : ""}const p=(async()=>{try{${fetched}const f=${isFetched ? later : "M[i]"};await w;A(f,r,u)}catch(e){reportError(e)}})();u||P.set(r,p)},`,
    `W=(r,u)=>{let n;const c=r.getAttribute("data-l"),b=r.getAttribute("data-l-"+r.dataset.u),l=u?b:c,t=!u&&l&&b==c,g=()=>n||(n=1,F(r,u),t&&F(r,1))${loads.has("interact-by") ? ",o=g" : ""};if(u&&X.has(r))return;t&&X.add(r);${waits.join("")}g()},`,
    `G=${holds ? "m=>[0,1].map(u=>{if(m===1)V.l=u?0:[];" : "()=>[0,1].map(u=>"}document.querySelectorAll(u?"[data-u]":"[data-c]").forEach(r=>${again ? `${branches ? "r.isConnected&&" : ""}!S[u].has(r)&&${nested ? "N(r)&&" : ""}(S[u].add(r),W(r,u))` : "W(r,u)"})${holds ? `;if(m===1&&!u){const l=V.l;V.l=0;l.map(f=>f())}}` : ""});`,
    loads.has("interact-by") ? listen : "",
    branches ? watching(holds) : "",
    "G()",
  ].join("");
}

// The roots without a `load` that wait for the late root `r`, also in its sides that are not shown, and whether the roots that `r` waits for have started.
const inside = 'I=(r,i=r.dataset.c)=>[...(r.content||r).querySelectorAll("[data-w~="+i+"]:not([data-l]),template")].flatMap(k=>k.dataset.w?[k,...I(k)]:I(k,i)),';
const waiting = 'E=new WeakSet,N=r=>!r.dataset.w?.split(" ").some(i=>!E.has(r.parentElement.closest("[data-c="+i+"]"))),';

function nestedEntry(components: readonly { load: string }[], load: LoadConfig, { branches, holds, isFetched, hasEager, fetched }: Forms & { hasEager: boolean }): string {
  const loads = new Set(components.map((component) => component.load));
  return [
    `${holds ? holding : ""}S=new WeakSet,${waiting}`,
    loads.has("interact-by") ? watched : "",
    holds ? "D=(r,f=M[r.dataset.c])=>{f&&T(f,r);E.add(r);G()}," : `D=(r,f=M[r.dataset.c])=>{try{f&&(f(r),r.dataset.enhanced="")}catch(e){reportError(e)}E.add(r);G()},`,
    isFetched ? `J=async({dataset:{c}})=>{try{M[c]||=${fetched("c")}}catch(e){reportError(e)}},` : "",
    isFetched ? `${inside}F=async r=>{await Promise.all([r,...I(r)].map(J));${branches ? "r.isConnected?D(r):S.delete(r)" : "D(r)"}},` : "F=r=>(D(r),1),",
    `Q=(s,f)=>document.querySelectorAll(s).forEach(r=>${branches ? "r.isConnected&&" : ""}!S.has(r)&&N(r)&&(S.add(r),f(r))),`,
    holds ? "G=m=>{if(m===1)V.l=[];" : "G=()=>{",
    hasEager ? holds ? 'Q("[data-c]:not([data-l]):not([data-w])",r=>T(M[r.dataset.c],r));' : 'Q("[data-c]:not([data-l]):not([data-w])",r=>{try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}});' : "",
    ...blocksOf(loads, load),
    loads.has("within") ? `Q("[data-w]:not([data-l])",${isFetched ? "r=>M[r.dataset.c]?D(r):F(r)" : "D"})` : "",
    holds ? release : "",
    "};",
    loads.has("interact-by") ? listen : "",
    branches ? watching(holds) : "",
    "G()",
  ].join("");
}

function importClause(all: readonly { given: string; local: string }[]): string {
  const [first] = all;
  if (first?.given === "default" && all.length === 1) return ` ${first.local} `;
  return `{${all.map(({ given, local }) => (given === local ? local : `${given} as ${local}`)).join(",")}}`;
}

export function pageEntry(
  components: readonly { id: string; load: string }[],
  chunks: ReadonlyMap<string, string>,
  load: LoadConfig,
  { whole = false, branches = false, shared = false, nested = false, held = [], names = new Map(), imports: importsOf = new Map(), first = [], apart = new Set() }: { whole?: boolean; branches?: boolean; shared?: boolean; nested?: boolean; held?: readonly string[]; names?: ReadonlyMap<string, string>; imports?: ReadonlyMap<string, readonly string[]>; first?: readonly string[]; apart?: ReadonlySet<string> } = {},
): string | undefined {
  if (components.length === 0) return undefined;
  const chunkOf = (id: string): string => {
    const chunk = chunks.get(id);
    if (chunk === undefined) throw new Error(`The client build wrote no chunk for the component ${id}.`);
    return scriptString(chunk);
  };
  const idsOf = (wanted: (load: string) => boolean): string[] =>
    [...new Set(components.filter((component) => wanted(component.load)).map(({ id }) => id))].sort(byCodeUnit);
  const eager = idsOf((strategy) => strategy === "eager");
  const lazy = idsOf((strategy) => strategy !== "eager").filter((id) => !isPlace(id));
  const named = whole ? idsOf(() => true).filter((id) => !isPlace(id)) : eager;
  // A place has no code of its own, only a start that others wait for.
  const places = idsOf(() => true).filter(isPlace);
  const taken = new Map<string, { given: string; local: string }[]>();
  named.forEach((id, index) => {
    const one = { given: names.get(id) ?? "default", local: importName(index) };
    taken.set(chunkOf(id), [...(taken.get(chunkOf(id)) ?? []), one]);
  });
  const rank = new Map(first.map((url, at) => [scriptString(url), at]));
  const imports = [...taken].sort(([a], [b]) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)).map(([chunk, all]) => `import${importClause(all)}from${chunk};`).join("");
  const holds = branches && held.length > 0;
  const map = `${holds ? "K=f=>r=>r.$h?r.$h(()=>f(r)):f(r)," : ""}M={${[...named.map((id, index) => `${id}:${holds && held.includes(id) ? `K(${importName(index)})` : importName(index)}`), ...places.map((id) => `"${id}"(){}`)].join(",")}}`;
  // A root in a side that is not shown stands in a template, so these pages look again when their elements change.
  const watch = `${watching(holds)}G()`;
  const fetchedIds = lazy.filter((id) => !named.includes(id));
  // A chunk and what it imports are asked for together, or a visitor would wait one round trip for each level.
  const reach = (id: string): string[] => [chunks.get(id) ?? "", ...(importsOf.get(chunks.get(id) ?? "") ?? [])];
  const there = new Set(named.flatMap(reach));
  const needed = new Map(fetchedIds.map((id) => [id, reach(id).filter((url, index) => index === 0 || !(there.has(url) || apart.has(url)))]));
  const isDeep = [...needed.values()].some((files) => files.length > 1);
  const files = isDeep ? [...new Set([...needed.values()].flat())].sort(byCodeUnit) : [];
  const urls = fetchedIds.map((id) => `${id}:${isDeep ? `[${needed.get(id)?.map((url) => files.indexOf(url)).join(",")}]` : chunkOf(id)}`);
  const maps = `${named.length + places.length === 0 ? (nested ? "M={}," : "") : `${map},`}${urls.length === 0 ? "" : `${isDeep ? `U=[${files.map(scriptString).join(",")}],` : ""}L={${urls.join(",")}},`}`;
  const given = fetchedIds.filter((id) => names.has(id)).map((id) => `${id}:"${names.get(id)}"`);
  const table = given.length === 0 ? "" : `H={${given.join(",")}},`;
  const member = (id: string): string => (given.length === 0 ? ".default" : given.length === urls.length ? `[H[${id}]]` : `[H[${id}]||"default"]`);
  const fetchOf = (id: string): string => `(${isDeep ? `await Promise.all(L[${id}].map(n=>import(U[n])))` : `await import(L[${id}])`})${isDeep ? "[0]" : ""}${member(id)}`;
  const forms = { branches, holds, nested, isStatic: named.length + places.length > 0, isFetched: urls.length > 0, fetched: fetchOf };
  if (nested && !shared) return `${imports}const ${maps}${table}${nestedEntry(components, load, { ...forms, hasEager: eager.length > 0 })}`;
  if (shared) {
    return `${imports}const ${maps}${table}${sharedEntry(new Set(components.map((component) => component.load)), load, forms)}`;
  }
  if (holds && lazy.length === 0) {
    return `${imports}const ${map},S=new WeakSet,T=(f,r,q)=>{let n;r.$h=q&&(g=>n=q.push(()=>T(g,r)));try{f(r);n||(r.dataset.enhanced="")}catch(e){reportError(e)}},G=m=>{const q=m&&[];for(const r of document.querySelectorAll("[data-c]"))r.isConnected&&!S.has(r)&&(S.add(r),T(M[r.dataset.c],r,q));q&&q.map(f=>f())};new MutationObserver(G).observe(document,{childList:true,subtree:true});G()`;
  }
  if (branches && lazy.length === 0) {
    return `${imports}const ${map},S=new WeakSet,G=()=>{for(const r of document.querySelectorAll("[data-c]"))if(r.isConnected&&!S.has(r)){S.add(r);try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}}};${watch}`;
  }
  if (lazy.length === 0) {
    return `${imports}const ${map};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}`;
  }
  const run = holds ? "T" : "A";
  const isWatching = components.some((component) => component.load === "interact-by");
  const imported = fetchOf("r.dataset.c");
  const fetched = urls.length === 0 ? "M[r.dataset.c]" : urls.length === lazy.length ? imported : `M[r.dataset.c]||${imported}`;
  return [
    imports,
    "const ",
    maps,
    table,
    holds ? holding : 'A=(f,r)=>{try{f(r);r.dataset.enhanced=""}catch(e){reportError(e)}},',
    isWatching ? watched : "",
    branches
      ? `S=new WeakSet,F=async r=>{const f=${fetched};r.isConnected?${run}(f,r):S.delete(r)},Q=(s,f)=>document.querySelectorAll(s).forEach(r=>r.isConnected&&!S.has(r)&&(S.add(r),f(r))),G=${holds ? "m=>{if(m===1)V.l=[];" : "()=>{"}`
      : `F=async r=>A(${fetched},r),Q=(s,f)=>document.querySelectorAll(s).forEach(f);`,
    eager.length === 0 ? "" : `Q("[data-c]:not([data-l])",r=>${run}(M[r.dataset.c],r));`,
    ...blocksOf(new Set(components.map((component) => component.load)), load),
    holds ? release : "",
    branches ? "};" : "",
    isWatching ? listen : "",
    branches ? watch : "",
  ].join("");
}
