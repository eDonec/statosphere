const once = 'x!==!1&&typeof x!="object"&&document.documentElement.setAttribute(t,x===!0?"":x)';
const again = '{const e=document.documentElement;x===!1||typeof x=="object"?e.removeAttribute(t):e.setAttribute(t,x===!0?"":x)}';

// Runs in the head, before the first paint. A value here follows the rules of `reflect` in `src/client/store.ts`.
const script = (stores: string, write: string): string =>
  `for(const[a,k,v,f]of ${stores}){let s={};try{const[w,o]=JSON.parse(self[a].getItem(k));if(w===v)s={...o}}catch{}for(const[n,t,i]of f){const x=(n in s?s[n]:i)??!1;${write}}}`;

export function reflectScript(reflected: readonly string[], isDrawnAhead = false): string {
  if (reflected.length === 0) return "";
  const stores = `[${reflected.join(",").replaceAll("<", "\\u003c")}]`;
  return isDrawnAhead ? `{const g=()=>{${script(stores, again)}};g();document.addEventListener("prerenderingchange",g)}` : script(stores, once);
}
