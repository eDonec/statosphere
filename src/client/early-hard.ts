import type { Control, Judge } from "./early.ts";

export const judge: Judge = (still, el, bound, runs, later) => {
  const typing = el.matches(":focus") && /^(te|sea|[upen])/.test(el.type);
  const named = `${el.localName}[name=${JSON.stringify(el.name)}]`;
  if (!typing && el.closest("[data-k]") && performance.navigation?.type && (!el.name || document.querySelectorAll(named)[1])) return [];
  const picked = bound === true && (el.form ?? document).querySelector<Control>(`${named}[type=radio]:checked:not([checked])`);
  if (still && !picked) return [];
  const now = picked ? [] : runs.filter(([type]) => type > "d" || !typing);
  if (!now[0]) {
    const late = (): void => {
      el.$waits = false;
      later();
    };
    el.$waits = true;
    if (picked) picked.$ = late;
    else el.addEventListener("blur", late, { once: true });
  }
  return now;
};
