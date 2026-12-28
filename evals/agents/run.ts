import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { findBrowser } from "../../src/cli/browser.ts";
import { repoRoot } from "../../test/helpers/site.ts";
import { audit } from "./audit.ts";

const upstream = "https://registry.npmjs.org";
const version = "0.2.99";

const { values } = parseArgs({
  options: {
    scenarios: { type: "string", default: readdirSync(join(import.meta.dirname, "scenarios")).toSorted().join(",") },
    each: { type: "string", default: "2" },
    parallel: { type: "string", default: "2" },
    model: { type: "string" },
    out: { type: "string" },
  },
});

function run(cwd: string, command: string): string {
  const { status, stdout, stderr } = spawnSync(command, { cwd, encoding: "utf8", shell: true });
  if (status !== 0) throw new Error(`${command} failed in ${cwd} with exit code ${status}:\n${stdout}${stderr}`);
  return stdout;
}

const packed = (folder: string, to: string): string => (JSON.parse(run(folder, `npm pack --json --pack-destination "${to}"`)) as [{ filename: string }])[0].filename;

function release(folder: string, stage: string): { manifest: Record<string, unknown>; tarball: Buffer } {
  const from = mkdtempSync(join(stage, "pack-"));
  run(from, `tar -xzf ${packed(folder, from)}`);
  const file = join(from, "package", "package.json");
  const { scripts: _, devDependencies: __, ...manifest } = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  manifest.version = version;
  writeFileSync(file, JSON.stringify(manifest, null, 2));
  return { manifest, tarball: readFileSync(join(from, packed(join(from, "package"), from))) };
}

async function registry(folders: readonly string[], stage: string): Promise<{ server: Server; url: string }> {
  const releases = new Map(folders.map((folder) => release(folder, stage)).map((item) => [String(item.manifest.name), item]));
  let url = "";
  const server = createServer(async ({ url: path = "/", method, headers }, response) => {
    const [name = "", file] = decodeURIComponent(path.slice(1)).split("/-/");
    const own = releases.get(name);
    if (own !== undefined && file !== undefined) {
      response.end(own.tarball);
      return;
    }
    if (own !== undefined) {
      const integrity = `sha512-${createHash("sha512").update(own.tarball).digest("base64")}`;
      const dist = { tarball: `${url}/${name}/-/${name}-${version}.tgz`, integrity };
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ name, "dist-tags": { latest: version }, versions: { [version]: { ...own.manifest, dist } } }));
      return;
    }
    if (method !== "GET") {
      response.writeHead(404).end();
      return;
    }
    try {
      const answer = await fetch(`${upstream}${path}`, { headers: { accept: headers.accept ?? "*/*" } });
      response.writeHead(answer.status, { "content-type": answer.headers.get("content-type") ?? "application/octet-stream" });
      response.end(Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      response.writeHead(502).end(String(error));
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, url };
}

// As root on Linux an agent gets a /tmp and processes of its own, and does not see this repository, the browsers its tests installed or the folders of other users.
function apart(home: string, command: string, args: readonly string[]): [command: string, args: readonly string[]] {
  if (process.platform !== "linux" || process.getuid?.() !== 0) return [command, args];
  const [tmp, empty] = [join(home, "tmp"), join(home, "empty")];
  mkdirSync(tmp);
  chmodSync(tmp, 0o1777);
  mkdirSync(empty);
  const hidden = [repoRoot, join(homedir(), ".cache", "ms-playwright"), ...(homedir().startsWith("/home/") ? [] : ["/home"])].filter((folder) => existsSync(folder));
  const mounts = [`mount --bind "${tmp}" /tmp`, ...hidden.map((folder) => `mount --bind "${empty}" "${folder}"`)];
  return ["unshare", ["--mount", "--pid", "--fork", "--mount-proc", "sh", "-c", `${mounts.join(" && ")} && exec "$0" "$@"`, command, ...args]];
}

function agent(home: string, scenario: string, registryUrl: string): Promise<number> {
  const work = join(home, scenario);
  const from = join(import.meta.dirname, "scenarios", scenario);
  mkdirSync(work, { recursive: true });
  if (existsSync(join(from, "given"))) cpSync(join(from, "given"), work, { recursive: true });
  writeFileSync(join(home, "scenario"), scenario);
  const nowhere = "http://127.0.0.1:9";
  const env = {
    ...process.env,
    npm_config_registry: registryUrl,
    npm_config_cache: join(home, "npm-cache"),
    npm_config_yes: "true",
    HTTP_PROXY: nowhere,
    HTTPS_PROXY: nowhere,
    NO_PROXY: "127.0.0.1,localhost,.anthropic.com,.claude.ai,.claude.com",
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  };
  for (const name of Object.keys(env)) if (/^PLAYWRIGHT_|^CLAUDE(CODE$|_CODE_(SESSION|ENTRYPOINT|CHILD)|_PROJECT_DIR$)/.test(name)) delete (env as NodeJS.ProcessEnv)[name];
  const tools = ["Bash", "Read", "Write", "Edit", "Glob", "Grep"];
  const args = [
    "--print",
    "--verbose",
    "--output-format", "stream-json",
    "--restricted",
    "--strict-mcp-config",
    "--setting-sources", "project",
    "--tools", tools.join(","),
    "--allowedTools", tools.join(","),
    "--no-session-persistence",
    ...(values.model === undefined ? [] : ["--model", values.model]),
  ];
  const child = spawn(...apart(home, "claude", args), { cwd: work, env, stdio: ["pipe", "pipe", "pipe"], shell: process.platform === "win32" });
  child.stdin.end(readFileSync(join(from, "task.md")));
  child.stdout.pipe(createWriteStream(join(home, "transcript.jsonl")));
  child.stderr.pipe(createWriteStream(join(home, "stderr.txt")));
  return new Promise((done) => child.on("close", (code) => done(code ?? 1)));
}

console.log(`Agents have the browser ${findBrowser()}`);
const out = values.out ?? mkdtempSync(join(tmpdir(), "agents-"));
mkdirSync(join(out, "stage"), { recursive: true });
run(repoRoot, "npm run build");
const { server, url } = await registry([repoRoot, join(repoRoot, "create-stato-site")], join(out, "stage"));
console.log(`Agents work in ${out}, with the registry ${url}`);

const waiting = Array.from({ length: Number(values.each) }, (_, at) =>
  values.scenarios.split(",").map((scenario) => ({ scenario, home: join(out, `${scenario}-${at + 1}`) })),
).flat().filter(({ home }) => !existsSync(home));

async function worker(): Promise<void> {
  for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
    const { scenario, home } = next;
    const started = Date.now();
    const code = await agent(home, scenario, url);
    const { turns, cost, browser, breaches } = audit(join(home, "transcript.jsonl"), repoRoot);
    const minutes = Math.round((Date.now() - started) / 60_000);
    console.log(`${basename(home)}: exit ${code}, ${minutes} min, ${turns} turns, $${cost.toFixed(2)}, look ${browser.looks} (${browser.visits} visits), own browser ${browser.own}, ${breaches.length === 0 ? "no breach" : breaches.join("; ")}`);
  }
}

await Promise.all(Array.from({ length: Number(values.parallel) }, worker));
cpSync(join(import.meta.dirname, "scenarios"), join(out, "scenarios"), { recursive: true });
server.close();
