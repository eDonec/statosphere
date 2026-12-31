import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { loadConfig } from "../../config/load.ts";
import { folderOf, startStaticServer } from "../../dev/static.ts";
import type { Flags } from "../args.ts";
import { interrupted } from "../interrupted.ts";
import type { Io } from "../main.ts";
import { projectOf, refuseLibrary } from "./build.ts";

export async function preview(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  const config = await loadConfig(root, configPath);
  refuseLibrary(config, "preview");
  const folder = resolve(root, config.outDir);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    throw new Error(`No output folder at ${folder}. Run stato build first.`);
  }
  const level = flags.level ?? 1;
  const server = await startStaticServer({
    root: folder,
    level,
    port: flags.port ?? 4173,
    base: config.base,
    toBase: true,
    ...(flags.host === undefined ? {} : { host: flags.host }),
  });
  io.err(`Serving ${folder} at ${new URL(folderOf(config.base), server.url).href} with host level ${level}. Press Ctrl+C to stop.`);
  await interrupted();
  await server.close();
  return 0;
}
