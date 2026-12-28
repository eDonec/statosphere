import { loadConfig } from "../../config/load.ts";
import { startDevServer } from "../../dev/server.ts";
import type { Flags } from "../args.ts";
import { interrupted } from "../interrupted.ts";
import type { Io } from "../main.ts";
import { projectOf, refuseLibrary, requireInstall } from "./build.ts";

export async function dev(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  requireInstall(root, configPath);
  // Another mistake in the config is shown in the page, which follows the edit that mends it.
  refuseLibrary(await loadConfig(root, configPath).catch(() => undefined), "dev");
  const server = await startDevServer({
    root,
    port: flags.port ?? 5173,
    log: (line) => io.err(line),
    ...(configPath === undefined ? {} : { configPath }),
    ...(flags.host === undefined ? {} : { host: flags.host }),
  });
  io.err(`Serving ${root} at ${server.url}. Press Ctrl+C to stop.`);
  await interrupted();
  await server.close();
  return 0;
}
