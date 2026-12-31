import { pathToFileURL } from "node:url";

export interface Finding { id: string; what: string }
export interface Result { total: number; right: number; wrong: Finding[]; refused: Finding[]; notes?: string[] }

export const loader = (repo: string) => (path: string) => import(pathToFileURL(`${repo}/${path}`).href);
export const engineOf = async (repo: string) => (await loader(repo)("node_modules/@playwright/test/index.mjs"))[process.env.ENGINE ?? "chromium"];
export const isDev = process.env.DEV === "1";

export function finish(result: Result): Promise<never> {
  return new Promise(() => process.stdout.write(`\nRESULT${JSON.stringify(result)}\n`, () => process.exit(0)));
}

export async function serve(repo: string, root: string): Promise<{ url: string; close(): Promise<void> }> {
  const load = loader(repo);
  if (!isDev) return (await load("src/dev/static.ts")).startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  const server = await (await load("src/dev/server.ts")).startDevServer({ root, port: 0, log: () => {} });
  await server.ready;
  return server;
}

export async function buildKept<Case extends { n: number }>(repo: string, name: string, first: Case[], filesOf: (cases: Case[]) => Record<string, string>) {
  const load = loader(repo);
  const [{ build }, { writeSite }] = [await load("src/build/index.ts"), await load("test/helpers/site.ts")];
  const refused = new Map<number, string>();
  const warned = new Map<number, string>();
  let cases = first;
  for (;;) {
    const root = writeSite(name, filesOf(cases));
    const bad = new Map<number, string>();
    const add = (text: string, why: string) => {
      const n = /k(\d+)\.tsx have the same id/.exec(text)?.[1] ?? /k(\d+)(?:\.client)?\.tsx?/.exec(text)?.[1] ?? /\/k(\d+)\//.exec(text)?.[1];
      if (n === undefined) throw new Error(why);
      bad.set(Number(n), why.slice(0, 400));
    };
    try {
      for (const { severity, code, file, message } of (await build({ root })).diagnostics) {
        if (severity === "error") add(`${file} ${message}`, `${code} ${message}`);
        else if (/k(\d+)\.tsx?/.test(`${file} ${message}`)) warned.set(Number(/k(\d+)\.tsx?/.exec(`${file} ${message}`)![1]), `${code} ${message}`.slice(0, 160));
      }
    } catch (error) {
      const { message, stack } = error as Error;
      add(`${message}\n${stack}`, `THROWN ${message}`);
    }
    if (bad.size === 0) return { root, cases, refused, warned };
    for (const [n, why] of bad) refused.set(n, why);
    cases = cases.filter(({ n }) => !bad.has(n));
  }
}

export const listed = (refused: Map<number, string>): Finding[] => [...refused].map(([n, what]) => ({ id: String(n), what }));
