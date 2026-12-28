export interface Key {
  key: string;
  code: string;
  windowsVirtualKeyCode: number;
  text?: string;
}

export const modifiers = { Alt: 1, Control: 2, Meta: 4, Shift: 8 } as const;

export type Modifier = keyof typeof modifiers;

export const isModifier = (name: string): name is Modifier => Object.hasOwn(modifiers, name);

const named: Readonly<Record<string, readonly [code: number, text?: string]>> = {
  Backspace: [8],
  Tab: [9],
  Enter: [13, "\r"],
  Shift: [16],
  Control: [17],
  Alt: [18],
  Escape: [27],
  PageUp: [33],
  PageDown: [34],
  End: [35],
  Home: [36],
  ArrowLeft: [37],
  ArrowUp: [38],
  ArrowRight: [39],
  ArrowDown: [40],
  Insert: [45],
  Delete: [46],
  Meta: [91],
  ...Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`F${index + 1}`, [112 + index] as const])),
};

const besideLetters: readonly (readonly [code: string, number: number, characters: string])[] = [
  ["Semicolon", 186, ";:"],
  ["Equal", 187, "=+"],
  ["Comma", 188, ",<"],
  ["Minus", 189, "-_"],
  ["Period", 190, ".>"],
  ["Slash", 191, "/?"],
  ["Backquote", 192, "`~"],
  ["BracketLeft", 219, "[{"],
  ["Backslash", 220, "\\|"],
  ["BracketRight", 221, "]}"],
  ["Quote", 222, "'\""],
];

const aboveDigits = ")!@#$%^&*(";

function placeOf(character: string): { code: string; windowsVirtualKeyCode: number } {
  if (/^[a-z]$/i.test(character)) return { code: `Key${character.toUpperCase()}`, windowsVirtualKeyCode: character.toUpperCase().charCodeAt(0) };
  const digit = /^\d$/.test(character) ? Number(character) : aboveDigits.indexOf(character);
  if (digit >= 0) return { code: `Digit${digit}`, windowsVirtualKeyCode: 48 + digit };
  const [code = "", number = 0] = besideLetters.find(([, , characters]) => characters.includes(character)) ?? [];
  return { code, windowsVirtualKeyCode: number };
}

export function keyOf(name: string): Key | undefined {
  if (name === " " || name === "Space") return { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " };
  if (Object.hasOwn(named, name)) {
    const [windowsVirtualKeyCode, text] = named[name] ?? [0];
    return { key: name, code: isModifier(name) ? `${name}Left` : name, windowsVirtualKeyCode, ...(text === undefined ? {} : { text }) };
  }
  return [...name].length === 1 ? { key: name, ...placeOf(name), text: name } : undefined;
}

export function chordOf(chord: string): { held: Modifier[]; key: Key } {
  const [, before = "", last = chord] = /^(.*)\+(.+|\+)$/s.exec(chord) ?? [];
  const held = before === "" ? [] : before.split("+");
  const unknown = held.find((name) => !isModifier(name));
  if (unknown !== undefined) throw new Error(`press: "${unknown}" is not held with another key. ${Object.keys(modifiers).join(", ")} are.`);
  const shift = held.includes("Shift");
  const key = keyOf(shift && /^[a-z]$/.test(last) ? last.toUpperCase() : last);
  if (key === undefined) throw new Error(`press: there is no key "${last}". Keys are one character, Space, ${Object.keys(named).join(", ")}. Use type for a text.`);
  return { held: held.filter(isModifier), key };
}
