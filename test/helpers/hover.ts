import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repoRoot } from "./site.ts";

interface Message {
  id?: number;
  method?: string;
  params?: { items?: unknown[] };
  result?: unknown;
  error?: { message: string };
}

interface Hover {
  contents: string | { value: string };
}

export interface HoverServer {
  hover(file: string, offset: number): Promise<string>;
  stop(): Promise<void>;
}

function connect(server: ChildProcessWithoutNullStreams): { send(message: object): void; request(method: string, params?: object): Promise<unknown> } {
  const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  let last = 0;
  let input = Buffer.alloc(0);
  const send = (message: object): void => {
    const body = JSON.stringify({ jsonrpc: "2.0", ...message });
    server.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  };
  const receive = ({ id, method, params, result, error }: Message): void => {
    if (id === undefined) return;
    if (method !== undefined) {
      send({ id, result: method === "workspace/configuration" ? (params?.items ?? []).map(() => null) : null });
      return;
    }
    const call = waiting.get(id);
    waiting.delete(id);
    if (error === undefined) call?.resolve(result);
    else call?.reject(new Error(error.message));
  };
  server.stdout.on("data", (chunk: Buffer) => {
    input = Buffer.concat([input, chunk]);
    for (;;) {
      const end = input.indexOf("\r\n\r\n");
      if (end === -1) return;
      const length = Number(/Content-Length: (\d+)/i.exec(input.toString("latin1", 0, end))?.[1]);
      if (input.length < end + 4 + length) return;
      const text = input.toString("utf8", end + 4, end + 4 + length);
      input = input.subarray(end + 4 + length);
      receive(JSON.parse(text) as Message);
    }
  });
  server.on("exit", () => {
    for (const { reject } of waiting.values()) reject(new Error("The language server has stopped."));
  });
  return {
    send,
    request: (method, params) =>
      new Promise((resolve, reject) => {
        last += 1;
        waiting.set(last, { resolve, reject });
        send({ id: last, method, params });
      }),
  };
}

export async function startHovers(root: string): Promise<HoverServer> {
  const server = spawn(process.execPath, [join(repoRoot, "node_modules/typescript/bin/tsc"), "--lsp", "-stdio"], { cwd: root });
  server.stderr.resume();
  const { send, request } = connect(server);
  const rootUri = pathToFileURL(root).href;
  await request("initialize", { processId: process.pid, rootUri, workspaceFolders: [{ uri: rootUri, name: "site" }], capabilities: { textDocument: { hover: { contentFormat: ["markdown"] } } } });
  send({ method: "initialized", params: {} });
  const open = new Map<string, string>();
  return {
    async hover(file, offset) {
      const uri = pathToFileURL(file).href;
      const text = open.get(file) ?? readFileSync(file, "utf8");
      if (!open.has(file)) {
        open.set(file, text);
        send({ method: "textDocument/didOpen", params: { textDocument: { uri, languageId: file.endsWith("x") ? "typescriptreact" : "typescript", version: 1, text } } });
      }
      const before = text.slice(0, offset).split("\n");
      const position = { line: before.length - 1, character: (before.at(-1) as string).length };
      const found = (await request("textDocument/hover", { textDocument: { uri }, position })) as Hover | null;
      if (found === null) return "";
      return typeof found.contents === "string" ? found.contents : found.contents.value;
    },
    async stop() {
      const ended = new Promise((resolve) => server.once("exit", resolve));
      await request("shutdown");
      send({ method: "exit" });
      await ended;
    },
  };
}
