const closing: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };
const token = /\\[^\n\r\f]|\/\*[\s\S]*?\*\/|"(?:[^"\\\n\r\f]|\\[\s\S])*"|'(?:[^'\\\n\r\f]|\\[\s\S])*'|(?<![-\w\u0080-\uffff\\])url\((?!\s*["'])\s*(?:[^\s"'()\\]|\\[^\n\r\f])*\s*\)|[\s\S]/giy;

// Whether a value is one whole declaration value: nothing in it ends the declaration, and nothing is left open for what follows it.
export function isWholeValue(value: string): boolean {
  const open: string[] = [];
  let before = "";
  for (const [text] of value.matchAll(token)) {
    if (/^["'\\]$/.test(text) || (text === "/" && value.startsWith("/*", before.length))) return false;
    if (text === ";" && open.length === 0) return false;
    if (text === "(" && /(url|\\[^\n\r\f][-\w\u0080-\uffff\\ ]*)$/i.test(before) && !/^\(\s*["']/.test(value.slice(before.length))) return false;
    const close = closing[text];
    if (close !== undefined) open.push(close);
    else if (/^[)\]}]$/.test(text) && open.pop() !== text) return false;
    before += text;
  }
  return open.length === 0;
}

export const isPropertyName = (name: string): boolean => /^[-\w\u0080-\uffff]+$/.test(name);
