export interface Row {
  id: number;
  label: string;
}

const adjectives = ["pretty", "large", "big", "small", "tall", "short", "long", "handsome", "plain", "quaint", "clean", "elegant", "easy", "angry", "crazy", "helpful", "mushy", "odd", "unsightly", "adorable", "important", "inexpensive", "cheap", "expensive", "fancy"];
const colours = ["red", "yellow", "blue", "green", "pink", "brown", "purple", "brown", "white", "black", "orange"];
const nouns = ["table", "chair", "house", "bbq", "desk", "car", "pony", "cookie", "sandwich", "burger", "pizza", "mouse", "keyboard"];

const pick = (words: readonly string[]): string => words[Math.floor(Math.random() * words.length)] ?? "";

let nextId = 1;

export function makeRows(count: number): Row[] {
  return Array.from({ length: count }, () => ({ id: nextId++, label: `${pick(adjectives)} ${pick(colours)} ${pick(nouns)}` }));
}

export function swapRows(rows: readonly Row[]): Row[] {
  const [second, late] = [rows[1], rows[998]];
  return second === undefined || late === undefined ? [...rows] : rows.with(1, late).with(998, second);
}

export function updateRows(rows: readonly Row[]): Row[] {
  return rows.map((row, i) => (i % 10 === 0 ? { ...row, label: `${row.label} !!!` } : row));
}
