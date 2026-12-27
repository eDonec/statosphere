import { emitKeypressEvents, type Key } from "node:readline";
import { createInterface } from "node:readline/promises";
import { styleText } from "node:util";

export interface Option<T> {
  value: T;
  label: string;
  hint?: string;
}

export class Cancelled extends Error {}

export interface Terminal {
  stdin: NodeJS.ReadableStream & { setRawMode(on: boolean): unknown };
  stdout: NodeJS.WritableStream & { columns?: number };
}

const answered = (question: string, answer: string): string => `${styleText("green", "+")} ${question} ${styleText("cyan", answer)}\n`;

export async function ask({ stdin, stdout }: Terminal, question: string, initial: string, problem: (answer: string) => string | undefined): Promise<string> {
  for (;;) {
    const lines = createInterface({ input: stdin, output: stdout });
    const answer = await new Promise<string>((resolve, reject) => {
      lines.once("close", () => reject(new Cancelled()));
      lines.question(`${styleText("cyan", "?")} ${question} ${styleText("dim", `(${initial})`)} `).then(resolve, reject);
    }).finally(() => lines.close());
    const value = answer.trim() === "" ? initial : answer.trim();
    const wrong = problem(value);
    if (wrong === undefined) return value;
    stdout.write(`${styleText("red", wrong)}\n`);
  }
}

export function choose<T>({ stdin, stdout }: Terminal, question: string, options: readonly Option<T>[], initial: T): Promise<T> {
  let at = Math.max(0, options.findIndex(({ value }) => value === initial));
  const width = Math.max(...options.map(({ label }) => label.length));
  const draw = (): void => {
    const rows = options.map(({ label, hint = "" }, index) => {
      const row = `${index === at ? ">" : " "} ${label.padEnd(width)}`;
      const room = Math.max(0, (stdout.columns ?? 80) - row.length - 3);
      return `${index === at ? styleText("cyan", row) : row}  ${styleText("dim", hint.length > room ? "" : hint)}\n`;
    });
    stdout.write(rows.join(""));
  };
  const clear = (lines: number): void => void stdout.write(`\x1b[${lines}A\x1b[J`);

  stdout.write(`${styleText("cyan", "?")} ${question} ${styleText("dim", "(arrow keys, then Enter)")}\n`);
  draw();
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    const done = (): void => {
      stdin.off("keypress", onKey);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const onKey = (_: string | undefined, key: Key): void => {
      if (key.name === "c" && key.ctrl) {
        done();
        reject(new Cancelled());
      } else if (key.name === "return" || key.name === "enter") {
        done();
        const chosen = options[at] as Option<T>;
        clear(options.length + 1);
        stdout.write(answered(question, chosen.label));
        resolve(chosen.value);
      } else if (key.name === "up" || key.name === "down") {
        at = (at + (key.name === "up" ? options.length - 1 : 1)) % options.length;
        clear(options.length);
        draw();
      }
    };
    stdin.on("keypress", onKey);
  });
}
