import type { ResolvedConfig } from "../config/define.ts";
import { byCodeUnit } from "../router/routes.ts";

export type LoadConfig = ResolvedConfig["load"];

function importName(index: number): string {
  const letter = String.fromCharCode(97 + (index % 26));
  return index < 26 ? letter : `${letter}${Math.floor(index / 26)}`;
}

function scriptString(text: string): string {
  return JSON.stringify(text).replaceAll("<", "\\u003c");
}

const strategies: readonly { name: string; code(load: LoadConfig): string }[] = [
  {
    name: "visible",
    code: ({ visibleMargin }) =>
      `Q("[data-l^=v]",r=>new IntersectionObserver((s,o)=>s.some(e=>e.isIntersecting)&&(o.disconnect(),F(r)),{rootMargin:${scriptString(visibleMargin)}}).observe(r));`,
  },
  {
    name: "idle",
    code: ({ idleTimeout }) => `Q("[data-l^=id]",r=>(self.requestIdleCallback||(f=>setTimeout(f,${idleTimeout})))(()=>F(r)));`,
  },
  {
    name: "interact",
    code: () =>
      'Q("[data-l^=in]",r=>{let n;["pointerenter","focusin","touchstart"].map(t=>r.addEventListener(t,()=>n||(n=F(r)),{once:true}))});',
  },
  {
    name: "media",
    code: () => 'Q("[data-l^=m]",r=>{const q=matchMedia(r.dataset.l.slice(6));(q.onchange=()=>q.matches&&(q.onchange=null,F(r)))()});',
  },
];

export function pageEntry(
  components: readonly { id: string; load: string }[],
  chunks: ReadonlyMap<string, string>,
  load: LoadConfig,
  { whole = false, branches = false }: { whole?: boolean; branches?: boolean } = {},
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
  const lazy = idsOf((strategy) => strategy !== "eager");
  const named = whole ? idsOf(() => true) : eager;
  const imports = named.map((id, index) => `import ${importName(index)} from${chunkOf(id)};`).join("");
  const map = `M={${named.map((id, index) => `${id}:${importName(index)}`).join(",")}}`;
  // A root in a side that is not shown stands in a template, so these pages look again when their elements change.
  const watch = "new MutationObserver(G).observe(document,{childList:true,subtree:true});G()";
  if (branches && lazy.length === 0) {
    return `${imports}const ${map},S=new WeakSet,G=()=>{for(const r of document.querySelectorAll("[data-c]"))if(r.isConnected&&!S.has(r)){S.add(r);try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}}};${watch}`;
  }
  if (lazy.length === 0) {
    return `${imports}const ${map};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}`;
  }
  const urls = lazy.filter((id) => !named.includes(id)).map((id) => `${id}:${chunkOf(id)}`);
  const imported = "(await import(L[r.dataset.c])).default";
  const fetched = urls.length === 0 ? "M[r.dataset.c]" : urls.length === lazy.length ? imported : `M[r.dataset.c]||${imported}`;
  return [
    imports,
    "const ",
    named.length === 0 ? "" : `${map},`,
    urls.length === 0 ? "" : `L={${urls.join(",")}},`,
    'A=(f,r)=>{try{f(r);r.dataset.enhanced=""}catch(e){reportError(e)}},',
    branches
      ? `S=new WeakSet,F=async r=>{const f=${fetched};r.isConnected?A(f,r):S.delete(r)},Q=(s,f)=>document.querySelectorAll(s).forEach(r=>r.isConnected&&!S.has(r)&&(S.add(r),f(r))),G=()=>{`
      : `F=async r=>A(${fetched},r),Q=(s,f)=>document.querySelectorAll(s).forEach(f);`,
    eager.length === 0 ? "" : 'Q("[data-c]:not([data-l])",r=>A(M[r.dataset.c],r));',
    ...strategies.filter(({ name }) => components.some((component) => component.load === name)).map(({ code }) => code(load)),
    branches ? `};${watch}` : "",
  ].join("");
}
