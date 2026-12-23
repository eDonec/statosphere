// Runs in the head, before the first paint. A value here follows the rules of `reflect` in `src/client/store.ts`.
const script = (stores: string): string =>
  `<script>for(const[a,k,v,f]of ${stores}){let s={};try{const[w,o]=JSON.parse(self[a].getItem(k));if(w===v)s={...o}}catch{}for(const[n,t,i]of f){const x=(n in s?s[n]:i)??!1;x!==!1&&typeof x!="object"&&document.documentElement.setAttribute(t,x===!0?"":x)}}</script>`;

export function reflectScript(reflected: readonly string[]): string {
  return reflected.length === 0 ? "" : script(`[${reflected.join(",").replaceAll("<", "\\u003c")}]`);
}
