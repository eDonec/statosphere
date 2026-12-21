import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { loadConfig } from "../../config/load.ts";
import { startStaticServer } from "../../dev/static.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { projectOf } from "./build.ts";

export function interrupted(): Promise<void> {
  return new Promise((done) => {
    const stop = (): void => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      done();
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
}

export async function preview(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  const config = await loadConfig(root, configPath);
  const folder = resolve(root, config.outDir);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    throw new Error(`No output folder at ${folder}. Run stato build first.`);
  }
  const level = flags.level ?? 1;
  const server = await startStaticServer({
    root: folder,
    level,
    port: flags.port ?? 4173,
    ...(flags.host === undefined ? {} : { host: flags.host }),
  });
  io.err(`Serving ${folder} at ${server.url} with host level ${level}. Press Ctrl+C to stop.`);
  await interrupted();
  await server.close();
  return 0;
}
