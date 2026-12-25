import { startDevServer } from "../../dev/server.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { projectOf } from "./build.ts";
import { interrupted } from "./preview.ts";

export async function dev(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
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
