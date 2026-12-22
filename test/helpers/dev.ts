import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type DevServer, type DevServerOptions, startDevServer } from "../../src/dev/server.ts";

export interface DevEvent {
  type: string;
  data: { server: string; version: number; [key: string]: unknown };
}

export interface DevProject {
  root: string;
  server: DevServer;
  url: string;
  log: string[];
  events: DevEvent[];
  edit(file: string, from: string, to: string): void;
  write(file: string, text: string): void;
  remove(file: string): void;
  after(change: () => void): Promise<DevEvent[]>;
  close(): Promise<void>;
}

const quietMs = 40;

export async function openDev(root: string, extra: Partial<DevServerOptions> = {}, base = "/"): Promise<DevProject> {
  const log: string[] = [];
  const server = await startDevServer({ root, port: 0, log: (line) => log.push(line), ...extra });
  await server.ready;
  const events: DevEvent[] = [];
  const stop = new AbortController();
  const response = await fetch(new URL(`${base}_stato/events`, server.url), { signal: stop.signal });
  const reading = (async () => {
    const decoder = new TextDecoder();
    let text = "";
    for await (const part of response.body ?? []) {
      text += decoder.decode(part, { stream: true });
      const blocks = text.split("\n\n");
      text = blocks.pop() ?? "";
      for (const block of blocks) {
        const [type = "", data = ""] = block.split("\n").map((line) => line.slice(line.indexOf(":") + 2));
        events.push({ type, data: JSON.parse(data) });
      }
    }
  })().catch(() => undefined);
  while (events.length === 0) await new Promise((done) => setTimeout(done, 5));
  const write = (file: string, text: string): void => {
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(`${target}.tmp`, text);
    renameSync(`${target}.tmp`, target);
  };
  return {
    root,
    server,
    url: server.url,
    log,
    events,
    write,
    edit(file, from, to) {
      const text = readFileSync(join(root, file), "utf8");
      if (!text.includes(from)) throw new Error(`${file} does not hold ${from}.`);
      write(file, text.replace(from, () => to));
    },
    remove: (file) => rmSync(join(root, file), { recursive: true }),
    async after(change) {
      const rebuilds = (): number => log.filter((line) => !line.includes("The render worker is restarted.")).length;
      const [seen, logged] = [events.length, rebuilds()];
      const deadline = Date.now() + 15_000;
      change();
      while (rebuilds() === logged) {
        if (Date.now() > deadline) throw new Error("The dev server did not rebuild within 15 seconds.");
        await new Promise((done) => setTimeout(done, 10));
      }
      await new Promise((done) => setTimeout(done, quietMs));
      return events.slice(seen);
    },
    async close() {
      stop.abort();
      await reading;
      await server.close();
    },
  };
}
