const closing: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };
const token = /\\[^\n\r\f]|\/\*[\s\S]*?\*\/|"(?:[^"\\\n\r\f]|\\[\s\S])*"|'(?:[^'\\\n\r\f]|\\[\s\S])*'|(?<![-\w\u0080-\uffff\\])url\((?!\s*["'])\s*(?:(?:[^\s"'()\\]|\\[^\n\r\f])+\s*)?\)|[\s\S]/giy;

// An address starts with a "/", which would end a comment there.
const starBeforeAddress = /\*\uE000a/;

// Whether a value is one whole declaration value: nothing in it ends the declaration, and nothing is left open for what follows it.
export function isWholeValue(value: string): boolean {
  if (starBeforeAddress.test(value)) return false;
  const open: string[] = [];
  let at = 0;
  let escapedName = false;
  for (const [text] of value.matchAll(token)) {
    if (/^["'\\]$/.test(text) || (text === "/" && value.startsWith("/*", at))) return false;
    if (text === ";" && open.length === 0) return false;
    if (text === "(" && (escapedName || /^url$/i.test(value.slice(Math.max(0, at - 3), at))) && !/^\(\s*["']/.test(value.slice(at))) return false;
    const close = closing[text];
    if (close !== undefined) open.push(close);
    else if (/^[)\]}]$/.test(text) && open.pop() !== text) return false;
    escapedName = (text.length === 2 && text.startsWith("\\")) || (escapedName && /^[-\w\u0080-\uffff\\ ]$/.test(text));
    at += text.length;
  }
  return open.length === 0;
}

export const isPropertyName = (name: string): boolean => /^[-\w\u0080-\uffff]+$/.test(name);
