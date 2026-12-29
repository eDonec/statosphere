import type { Control } from "./early.ts";

export const chosen = (el: Control): Control | null => (el.form ?? document).querySelector<Control>(`[type=radio][name=${JSON.stringify(el.name)}]:checked:not([checked])`);
