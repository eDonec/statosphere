import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { transformSync } from "esbuild";
import { repoRoot } from "./site.ts";

// TypeScript stops at a missing one of these before it looks for a name.
const needed = ["Array<T>", "Boolean", "CallableFunction", "Function", "IArguments", "NewableFunction", "Number", "Object", "Promise<T>", "PromiseLike<T>", "PromiseConstructorLike", "RegExp", "String", "Symbol", "TemplateStringsArray", "TypedPropertyDescriptor<T>", "ImportMeta", "Iterable<T, R, N>", "Iterator<T, R, N>", "IterableIterator<T, R, N>", "IteratorObject<T, R, N>", "IteratorYieldResult<T>", "IteratorReturnResult<T>", "Generator<T, R, N>", "AsyncIterable<T, R, N>", "AsyncIterator<T, R, N>", "AsyncIterableIterator<T, R, N>", "AsyncIteratorObject<T, R, N>", "AsyncGenerator<T, R, N>", "ImportAttributes", "ImportCallOptions", "Disposable", "AsyncDisposable"];

const neededAliases = ["Awaited<T>", "Exclude<T, U>", "Extract<T, U>", "NonNullable<T>", "Omit<T, K>", "Record<K, T>"];

// `name`, `event`, `open`, `status` and their like are left out: a page has them, and code that reads one has lost a variable.
export const pageNames: readonly string[] = (
  "Array ArrayBuffer Boolean DataView Date Error Float32Array Float64Array Function Infinity Int32Array Intl JSON Map Math NaN Number Object Promise Proxy RangeError Reflect RegExp Set String Symbol TypeError Uint8Array WeakMap WeakRef WeakSet " +
  "BigInt FinalizationRegistry Int16Array Int8Array Iterator SyntaxError Uint16Array Uint32Array Uint8ClampedArray decodeURIComponent encodeURIComponent isFinite isNaN parseFloat parseInt " +
  "AbortController AbortSignal Animation AudioContext BroadcastChannel Blob CSS CSSStyleSheet CSSTransition ClipboardItem Comment CompositionEvent CustomEvent DOMException DOMMatrix DOMMatrixReadOnly DOMParser DOMRect DataTransfer Document DocumentFragment DragEvent Element ElementInternals Event EventSource EventTarget File FileReader FocusEvent FormData HTMLAnchorElement " +
  "HTMLButtonElement HTMLCanvasElement HTMLDetailsElement HTMLDialogElement HTMLElement HTMLFormElement HTMLImageElement HTMLInputElement HTMLOptionElement HTMLSelectElement HTMLTemplateElement HTMLTextAreaElement Headers Image InputEvent IntersectionObserver KeyboardEvent " +
  "MouseEvent MutationObserver Node NodeFilter Option PerformanceObserver PointerEvent Range Request ResizeObserver Response SVGElement ShadowRoot SubmitEvent Text TextDecoder TextEncoder ToggleEvent TouchEvent URL URLSearchParams WebSocket Window Worker " +
  "addEventListener alert cancelAnimationFrame cancelIdleCallback clearInterval clearTimeout confirm console crypto customElements devicePixelRatio dispatchEvent document fetch getComputedStyle getSelection history indexedDB innerHeight innerWidth localStorage location matchMedia navigator performance queueMicrotask reportError " +
  "removeEventListener requestAnimationFrame requestIdleCallback scheduler screen scrollTo self sessionStorage setInterval setTimeout structuredClone trustedTypes visualViewport window"
).split(" ");

const missing = /^(?:\S*[\\/])?m(\d+)\.js\(\d+,\d+\): error TS(?:2304|2448|2449|2552|2580|2581|2582|2583|2584|2591|2592|2593|18004): .*?'([^']+)'/gm;

// esbuild drops a name of an export list that nothing declares, since it may be a type.
const exported = (code: string): string => [...code.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from\b)/g)].flatMap(([, names = ""]) => names.split(",")).flatMap((entry) => /^\s*(?!type\s)([\w$]+)/.exec(entry)?.[1] ?? []).map((name) => `void ${name};`).join("");

// The names that a module reads or writes and that it neither declares nor imports, as "<module>: <name>". `own` has the names its source declares: one of a page among them is lost too.
export function freeNames(modules: ReadonlyMap<string, string>, own: ReadonlyMap<string, ReadonlySet<string>> = new Map()): string[] {
  if (modules.size === 0) return [];
  const paths = [...modules.keys()];
  const taken = new Set([...own.values()].flatMap((names) => pageNames.filter((name) => names.has(name))));
  mkdirSync(join(repoRoot, ".tmp"), { recursive: true });
  const folder = mkdtempSync(join(repoRoot, ".tmp", "names-"));
  try {
    for (const [at, path] of paths.entries()) writeFileSync(join(folder, `m${at}.js`), `${transformSync(modules.get(path) ?? "", { loader: extname(path) === ".js" ? "js" : "ts", sourcefile: path, tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } } }).code}\n${exported(modules.get(path) ?? "")}\nexport {};\n`);
    writeFileSync(join(folder, "page.d.ts"), `${needed.map((type) => `interface ${type} {}`).join("\n")}\n${neededAliases.map((type) => `type ${type} = any;`).join("\n")}\n${pageNames.filter((name) => !taken.has(name)).map((name) => `declare var ${name}: any;`).join("\n")}\n`);
    const compilerOptions = { allowJs: true, checkJs: true, noEmit: true, noLib: true, noResolve: true, strict: false, target: "esnext", module: "esnext", moduleResolution: "bundler", types: [] };
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["*"] }));
    const { stdout, stderr } = spawnSync(process.execPath, [join(repoRoot, "node_modules", "typescript", "bin", "tsc"), "-p", folder, "--pretty", "false"], { encoding: "utf8", maxBuffer: 1 << 28 });
    const other = /^(?:error TS\d+|\S*(?:tsconfig\.json|page\.d\.ts)\().*$|^\S+: error TS1(?!117:)\d{3}:.*$/m.exec(stdout)?.[0] ?? stderr;
    if (other !== "") throw new Error(`The names were not read: ${other}`);
    const lost = [...stdout.matchAll(missing)].map(([, at, name = ""]) => ({ path: paths[Number(at)] ?? "", name }));
    return [...new Set(lost.filter(({ path, name }) => !taken.has(name) || own.get(path)?.has(name)).map(({ path, name }) => `${path}: ${name}`))].sort();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
