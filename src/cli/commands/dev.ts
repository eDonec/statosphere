import { startDevServer } from "../../dev/server.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { projectOf } from "./build.ts";
import { interrupted } from "./preview.ts";

export async function dev(cwd: string, flags: Flags, io: Io): Promise<number> {
  const allowed = new Set(["config", "port", "host"]);
  const extra = Object.keys(flags).find((flag) => !allowed.has(flag));
  if (extra !== undefined) {
    io.err(`stato dev takes --config, --port and --host and no other flag, got --${extra}.`);
    return 1;
  }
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
