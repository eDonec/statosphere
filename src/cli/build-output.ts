import type { Progress, Step } from "../build/progress.ts";
import type { Report } from "../build/report.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";

const labels: Readonly<Record<Step, readonly [doing: string, done: string, unit?: string]>> = {
  config: ["Reading the config", "Read the config"],
  read: ["Reading the modules", "Read the modules", "module"],
  follow: ["Following props and state between components", "Followed props and state between components"],
  compile: ["Compiling the modules", "Compiled the modules", "module"],
  link: ["Linking the server modules", "Linked the server modules"],
  styles: ["Building the stylesheets", "Built the stylesheets"],
  load: ["Loading the site to render it", "Loaded the site to render it"],
  render: ["Rendering the pages", "Rendered the pages", "page"],
  scripts: ["Bundling the browser scripts", "Bundled the browser scripts"],
  compare: ["Comparing the build with the browser", "Compared the build with the browser"],
  finish: ["Finishing the pages", "Finished the pages", "page"],
  write: ["Writing the output", "Wrote the output"],
};
const order = Object.keys(labels) as Step[];
const labelWidth = Math.max(...Object.values(labels).map(([, done]) => done.length));
const unitWidth = 14;
const barWidth = 24;
const redrawMs = 80;
const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

type Paint = (text: string) => string;

export interface Look {
  bold: Paint;
  dim: Paint;
  good: Paint;
  bad: Paint;
  warn: Paint;
  accent: Paint;
}

export function lookOf(isColoured: boolean): Look {
  const paint = (open: number, close: number): Paint => (isColoured ? (text) => `\x1b[${open}m${text}\x1b[${close}m` : (text) => text);
  return { bold: paint(1, 22), dim: paint(2, 22), good: paint(32, 39), bad: paint(31, 39), warn: paint(33, 39), accent: paint(36, 39) };
}

export interface Terminal {
  isTTY?: boolean | undefined;
  columns?: number | undefined;
  write(text: string): unknown;
}

export const isColoured = (stream: Terminal, env: NodeJS.ProcessEnv = process.env): boolean => stream.isTTY === true && !env.NO_COLOR && env.TERM !== "dumb";

const grouped = (count: number): string => count.toLocaleString("en-US");
const counted = (count: number, unit: string): string => `${grouped(count)} ${unit}${count === 1 ? "" : "s"}`;
export const timeText = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
export const sizeText = (bytes: number): string => (bytes < 1000 ? `${bytes} B` : bytes < 1_000_000 ? `${(bytes / 1000).toFixed(1)} kB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

export interface BuildOutput {
  progress: Progress;
  end(ok: boolean): void;
}

interface Running {
  step: Step;
  from: number;
  done: number | undefined;
  of: number | undefined;
}

const doneLine = ({ step, from, done, of }: Running, now: number, ok: boolean, { good, bad, dim }: Look): string => {
  const [doing, past, unit] = labels[step];
  const count = unit === undefined || (of ?? done) === undefined ? "" : counted((ok ? (of ?? done) : done) ?? 0, unit);
  return `  ${ok ? good("✓") : bad("✗")} ${(ok ? past : doing).padEnd(labelWidth)}  ${dim(count.padStart(unitWidth))}  ${dim(timeText(now - from).padStart(7))}`;
};

function runningLine({ step, from, done, of }: Running, now: number, frame: number, width: number, { accent, dim }: Look): string {
  const [doing, , unit = ""] = labels[step];
  const time = timeText(now - from);
  const hasBar = done !== undefined && of !== undefined && of > 0;
  const filled = hasBar ? Math.round((Math.min(done, of) / of) * barWidth) : 0;
  const count = done === undefined || unit === "" ? "" : of === undefined ? counted(done, unit) : `${grouped(done)}/${grouped(of)}`;
  const plain = `  * ${doing}${hasBar ? `  ${" ".repeat(barWidth)}` : ""}${count === "" ? "" : `  ${count}`}  ${time}`;
  const spinner = accent(frames[frame % frames.length] as string);
  if (plain.length >= width) return `  ${spinner} ${doing.slice(0, Math.max(0, width - 5))}`;
  return `  ${spinner} ${doing}${hasBar ? `  ${accent("━".repeat(filled))}${dim("─".repeat(barWidth - filled))}` : ""}${count === "" ? "" : `  ${count}`}  ${dim(time)}`;
}

function follower(ended: (running: Running, now: number, ok: boolean) => void, moved: (running: Running, now: number) => void): BuildOutput & { running(): Running | undefined } {
  let running: Running | undefined;
  return {
    running: () => running,
    progress(step, done, of) {
      const now = performance.now();
      if (running !== undefined && order.indexOf(step) < order.indexOf(running.step)) return;
      if (running?.step !== step) {
        if (running !== undefined) ended(running, now, true);
        running = { step, from: now, done, of };
      } else Object.assign(running, { done: done ?? running.done, of: of ?? running.of });
      moved(running, now);
    },
    end(ok) {
      if (running !== undefined) ended(running, performance.now(), ok);
      running = undefined;
    },
  };
}

export function liveOutput(stream: Terminal, look: Look): BuildOutput {
  const write = stream.write.bind(stream);
  const clear = "\r\x1b[2K";
  let frame = 0;
  let drawnAt = Number.NEGATIVE_INFINITY;
  let timer: NodeJS.Timeout | undefined;
  let isOpen = false;
  const over = (): string => {
    const start = isOpen ? "\n" : clear;
    isOpen = false;
    return start;
  };
  const draw = (running: Running, now: number): void => {
    drawnAt = now;
    frame += 1;
    write(over() + runningLine(running, now, frame, stream.columns ?? 80, look));
  };
  const steps = follower(
    (running, now, ok) => {
      write(`${over()}${doneLine(running, now, ok, look)}\n`);
      drawnAt = Number.NEGATIVE_INFINITY;
    },
    (running, now) => {
      if (now - drawnAt >= redrawMs) draw(running, now);
    },
  );
  const outputs = [process.stdout, process.stderr].map((output) => ({ output, own: output.write }));
  const release = (): void => {
    for (const { output, own } of outputs) output.write = own;
    clearInterval(timer);
    write("\x1b[?25h");
    process.off("exit", release);
  };
  for (const { output } of outputs) {
    if (output.isTTY !== true) continue;
    output.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
      const text = typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk);
      write((isOpen ? "" : clear) + text);
      isOpen = !text.endsWith("\n");
      (rest.find((one) => typeof one === "function") as (() => void) | undefined)?.();
      return true;
    }) as typeof output.write;
  }
  write("\x1b[?25l");
  process.on("exit", release);
  timer = setInterval(() => {
    const running = steps.running();
    if (running !== undefined) draw(running, performance.now());
  }, redrawMs);
  timer.unref();
  return {
    progress: steps.progress,
    end(ok) {
      steps.end(ok);
      release();
    },
  };
}

const shownWhole = 3;
const firstSentence = (message: string): string => /^[\s\S]*?\.(?=\s|$)/.exec(message)?.[0].replace(/\s+/g, " ") ?? message;

export function shortWarnings(warnings: readonly Diagnostic[], placeOf: (warning: Diagnostic) => string, { bold, dim, warn }: Look): string | undefined {
  if (warnings.length <= shownWhole) return undefined;
  const byCode = new Map<string, Diagnostic[]>();
  for (const warning of warnings) byCode.set(warning.code, [...(byCode.get(warning.code) ?? []), warning]);
  const groups = [...byCode].map(([code, found]) => [
    `  ${warn("!")} ${bold(code)}  ${counted(found.length, "warning")}  ${dim(`npx statosphere guide ${code}`)}`,
    ...found.flatMap((warning) => [`    ${firstSentence(warning.message)}`, `      ${dim(placeOf(warning))}`]),
  ].join("\n"));
  return ["", groups.join("\n\n")].join("\n");
}

const budgetNames: Readonly<Record<string, string>> = { component: "Largest component", pageJs: "Most script on a page", pageHtml: "Largest page", captures: "Most captured data" };

export function summary(report: Report, { ms, outDir, warnings }: { ms: number; outDir: string; warnings: number }, { bold, dim, good, warn, accent }: Look): string {
  const { pages, components = [], budgets } = report;
  const isLibrary = report.components !== undefined;
  const rows: { name: string; value: string; note: string; isOver?: boolean }[] = [];
  if (isLibrary) rows.push({ name: "Live components", value: grouped(components.length), note: `${sizeText(components.reduce((sum, { gzipBytes }) => sum + gzipBytes, 0))} of script with gzip` });
  else {
    const withScript = pages.filter(({ scriptBytes }) => scriptBytes > 0).length;
    rows.push({ name: "Pages", value: grouped(pages.length), note: withScript === 0 ? "none with script" : `${grouped(withScript)} with script` });
  }
  for (const [name, { largest, limit, at }] of Object.entries(isLibrary ? { component: budgets.component } : budgets)) {
    if (at !== null) rows.push({ name: budgetNames[name] ?? name, value: sizeText(largest), note: `${largest > limit ? "over" : "of"} ${sizeText(limit)} with gzip, ${at}`, isOver: largest > limit });
  }
  const [names, values] = [Math.max(...rows.map(({ name }) => name.length)), Math.max(...rows.map(({ value }) => value.length))];
  return [
    "",
    `  ${good(bold("Built"))} ${accent(outDir)} in ${bold(timeText(ms))}${warnings === 0 ? "" : `, with ${counted(warnings, "warning")}`}`,
    "",
    ...rows.map(({ name, value, note, isOver }) => `  ${name.padEnd(names)}  ${(isOver === true ? warn : bold)(value.padStart(values))}  ${dim(note)}`),
    "",
    `  ${dim(`stato build --verbose lists every ${isLibrary ? "component" : "page"}${warnings > shownWhole ? " and prints the warnings whole" : ""}.`)}`,
    "",
  ].join("\n");
}
