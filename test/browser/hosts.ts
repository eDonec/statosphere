import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface Host {
  key: string;
  name: string;
  program: string;
  folder?: "kit";
}

interface Command {
  program: string;
  args: readonly string[];
  cwd: string;
  url: string;
}

export const referenceHosts: readonly Host[] = [
  { key: "PYTHON", name: "python3 -m http.server", program: "python3" },
  { key: "BUSYBOX", name: "busybox httpd", program: "busybox" },
];

// The same two servers, on the pages that the publisher of examples/block-kit wrote.
export const kitHosts: readonly Host[] = referenceHosts.map((host) => ({ ...host, key: `KIT_${host.key}`, folder: "kit" }));

export const previewHost: Host = { key: "PREVIEW", name: "stato preview --level 2", program: "node" };

export const fileHost: Host = { key: "FILE", name: "stato preview --level 0", program: "node" };

const fileConfig = "stato.file.config.ts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const siteRoot = join(repoRoot, "examples", "site");
const outDir = join(siteRoot, "dist");
const kitRoot = join(repoRoot, "examples", "block-kit");
const cli = join(repoRoot, "dist", "cli", "main.js");

// Windows refuses a connection beyond the queue of five that http.server asks for, where Linux tries it again.
const longQueue = [
  "import http.server as h, sys",
  "h.ThreadingHTTPServer.request_queue_size = 128",
  "h.test(h.SimpleHTTPRequestHandler, h.ThreadingHTTPServer, port=int(sys.argv[1]), bind='127.0.0.1')",
].join("\n");

const urlVariable = (host: Host): string => `STATO_HOST_${host.key}_URL`;

export const missingMessage = (host: Host): string =>
  `${host.program} is not installed, so the tests on ${host.name} are skipped.`;

export function hostUrl(host: Host): string | undefined {
  const url = process.env[urlVariable(host)];
  return url === undefined || url === "" ? undefined : url;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function realPython(): string | undefined {
  const candidates = process.platform === "win32" ? ["python3", "python"] : ["python3"];
  return candidates.find((program) => {
    const result = spawnSync(program, ["-c", "import sys; print(sys.version_info[0])"], {
      encoding: "utf8",
      timeout: 10_000,
    });
    return result.status === 0 && result.stdout.trim() === "3";
  });
}

function hasBusyboxHttpd(): boolean {
  const result = spawnSync("busybox", ["--list"], { encoding: "utf8", timeout: 10_000 });
  return result.status === 0 && result.stdout.split(/\r?\n/).includes("httpd");
}

function buildSite(flags: readonly string[] = []): void {
  if (!existsSync(cli)) throw new Error(`${cli} is missing. Run npm run build first.`);
  for (const root of [siteRoot, join(repoRoot, "examples", "ui-kit"), kitRoot]) {
    if (!existsSync(join(root, "node_modules", "statosphere"))) throw new Error(`Run npm install in ${root}: it has no node_modules/statosphere.`);
  }
  const result = spawnSync(process.execPath, [cli, "build", ...flags], { cwd: siteRoot, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`stato build ${flags.join(" ")} failed in examples/site with exit code ${result.status}:\n${result.stdout}${result.stderr}`);
  }
}

function publishKit(): void {
  for (const args of [[cli, "build"], [join(kitRoot, "publish.ts")]]) {
    const result = spawnSync(process.execPath, args, { cwd: kitRoot, encoding: "utf8" });
    if (result.status !== 0) throw new Error(`node ${args.join(" ")} failed in examples/block-kit with exit code ${result.status}:\n${result.stdout}${result.stderr}`);
  }
}

async function waitUntilServing(child: ChildProcess, url: string, output: () => string): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`The host for ${url} exited before it served a request:\n${output()}`);
    }
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  child.kill();
  throw new Error(`The host for ${url} did not answer within 20 seconds:\n${output()}`);
}

async function start(command: Command): Promise<ChildProcess> {
  const child = spawn(command.program, command.args, { cwd: command.cwd, stdio: ["ignore", "ignore", "pipe"] });
  let output = "";
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (chunk: string) => {
    output = (output + chunk).slice(-4000);
  });
  const spawned = new Promise<void>((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  await spawned;
  await waitUntilServing(child, command.url, () => output);
  return child;
}

async function commandFor(host: Host): Promise<Command | undefined> {
  const port = await freePort();
  if (host === previewHost || host === fileHost) {
    return {
      program: process.execPath,
      args: [cli, "preview", ...(host === fileHost ? ["--config", fileConfig, "--level", "0"] : ["--level", "2"]), "--port", String(port)],
      cwd: siteRoot,
      url: `http://localhost:${port}/${host === fileHost ? "index.html" : ""}`,
    };
  }
  const url = `http://127.0.0.1:${port}/`;
  const folder = host.folder === "kit" ? join(kitRoot, "published") : outDir;
  if (host.program === "python3") {
    const python = realPython();
    if (python === undefined) return undefined;
    const args = process.platform === "win32" ? ["-c", longQueue, String(port)] : ["-m", "http.server", String(port), "--bind", "127.0.0.1"];
    return { program: python, args, cwd: folder, url };
  }
  if (!hasBusyboxHttpd()) return undefined;
  return { program: "busybox", args: ["httpd", "-f", "-p", `127.0.0.1:${port}`, "-h", folder], cwd: folder, url };
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  buildSite();
  buildSite(["--config", fileConfig]);
  publishKit();
  const children: ChildProcess[] = [];
  const stop = async (): Promise<void> => {
    await Promise.all(
      children.map(
        (child) =>
          new Promise<void>((resolve) => {
            if (child.exitCode !== null || child.signalCode !== null) {
              resolve();
              return;
            }
            child.once("exit", () => resolve());
            child.kill();
          }),
      ),
    );
  };
  try {
    for (const host of [...referenceHosts, ...kitHosts, previewHost, fileHost]) {
      const command = await commandFor(host);
      if (command === undefined) {
        if (process.env.CI) throw new Error(`${host.program} is not installed, and CI runs every browser test on ${host.name}.`);
        process.env[urlVariable(host)] = "";
        process.stderr.write(`${missingMessage(host)}\n`);
        continue;
      }
      children.push(await start(command));
      process.env[urlVariable(host)] = command.url;
    }
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}
