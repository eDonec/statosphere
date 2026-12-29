import { registerHooks } from "node:module";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MessageChannel, type MessagePort, receiveMessageOnPort, Worker } from "node:worker_threads";
import { onlyTheSiteHas } from "../compiler/package-from.ts";
import { isSiteModule } from "../compiler/plugin.ts";
import type { CompiledModule, CompilerAnswer, CompilerData, CompilerRequest } from "./compiler.ts";
import { setSite } from "./registry.ts";

type Answer<Kind extends CompilerRequest["kind"]> = Extract<CompilerAnswer, { kind: Kind }>;

const clientScheme = "stato-client://";
const waitMs = 120_000;

let compiler: { port: MessagePort; flag: Int32Array<SharedArrayBuffer> } | undefined;
let client: { entries: ReadonlyMap<string, string>; files: ReadonlyMap<string, string> } | undefined;
const modules = new Map<string, CompiledModule>();

function openCompiler(): NonNullable<typeof compiler> {
  const { port1, port2 } = new MessageChannel();
  const lock = new SharedArrayBuffer(4);
  const worker = new Worker(new URL(`./compiler${extname(import.meta.url)}`, import.meta.url), {
    workerData: { root: process.cwd(), lock, port: port2 } satisfies CompilerData,
    transferList: [port2],
    execArgv: [],
  });
  worker.unref();
  return { port: port1, flag: new Int32Array(lock) };
}

function ask<Kind extends CompilerRequest["kind"]>(request: Extract<CompilerRequest, { kind: Kind }>): Answer<Kind> {
  compiler ??= openCompiler();
  const { port, flag } = compiler;
  Atomics.store(flag, 0, 0);
  let received = receiveMessageOnPort(port);
  if (received === undefined) {
    port.postMessage(request);
    if (Atomics.wait(flag, 0, 0, waitMs) === "timed-out") {
      compiler = undefined;
      throw new Error(`The compiler of statosphere/register gave no answer in ${waitMs / 1000} s.`);
    }
    received = receiveMessageOnPort(port);
  }
  const answer = received?.message as CompilerAnswer;
  if (!answer.ok) {
    if (answer.dead === true) compiler = undefined;
    throw new Error(answer.message);
  }
  return answer as Answer<Kind>;
}

function siteFile(url: string): string | undefined {
  if (!url.startsWith("file:")) return undefined;
  const path = fileURLToPath(url);
  return isSiteModule(path) ? path : undefined;
}

const packageCopy = /^statosphere(?:\/|$)/;

const withoutQuery = (url: string): string => url.replace(/[?#].*$/, "");

export function clientEntry(id: string): string | undefined {
  client ??= ask({ kind: "client" });
  const path = client.entries.get(id);
  return path === undefined ? undefined : clientScheme + path;
}

export function register(): void {
  process.setSourceMapsEnabled(true);
  const site = pathToFileURL(join(process.cwd(), "package.json")).href;
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith(clientScheme)) return { url: specifier, shortCircuit: true };
      const { parentURL } = context;
      if (packageCopy.test(specifier)) {
        try {
          return next(specifier, { ...context, parentURL: site });
        } catch {
          return next(specifier, context);
        }
      }
      if (parentURL?.startsWith(clientScheme)) return { url: new URL(specifier, parentURL).href, shortCircuit: true };
      const importer = parentURL === undefined ? undefined : withoutQuery(parentURL);
      const compiled = importer === undefined ? undefined : modules.get(importer);
      const url = compiled?.imports.get(specifier);
      if (url !== undefined) return { url, shortCircuit: true };
      try {
        return next(specifier, context);
      } catch (error) {
        if (compiled === undefined || importer?.startsWith("file:") !== true || !onlyTheSiteHas(specifier, fileURLToPath(importer), process.cwd())) throw error;
        return next(specifier, { ...context, parentURL: site });
      }
    },
    load(url, context, next) {
      if (url.startsWith(clientScheme)) {
        const source = client?.files.get(url.slice(clientScheme.length));
        if (source === undefined) throw new Error(`The client build no longer holds ${url}. A site module was imported while \`attach\` ran: import it before.`);
        return { format: "module", source, shortCircuit: true };
      }
      const plain = withoutQuery(url);
      const file = modules.has(plain) ? undefined : siteFile(plain);
      if (file !== undefined) {
        const { root, info, modules: compiled } = ask({ kind: "modules", file });
        setSite({ root, info });
        client = undefined;
        for (const module of compiled) if (!modules.has(module.url)) modules.set(module.url, module);
        const asked = compiled.find((module) => module.url === pathToFileURL(file).href);
        if (asked !== undefined) modules.set(plain, asked);
      }
      const code = modules.get(plain)?.code;
      return code === undefined ? next(url, context) : { format: "module", source: code, shortCircuit: true };
    },
  });
}
