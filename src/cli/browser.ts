import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { Readable, Writable } from "node:stream";
import { pause } from "./inspect.ts";

type Params = Readonly<Record<string, unknown>>;

interface Message {
  id?: number;
  method?: string;
  params?: Params;
  result?: unknown;
  error?: { message: string };
  sessionId?: string;
}

export interface Tab {
  frame: string;
  send<Result = unknown>(method: string, params?: Params): Promise<Result>;
  on<Event>(method: string, listener: (event: Event) => void): void;
}

export interface Visitor {
  tab(): Promise<Tab>;
  close(): Promise<void>;
}

export interface Browser {
  visitor(): Promise<Visitor>;
  close(): Promise<void>;
}

interface Computer {
  platform: NodeJS.Platform;
  env: Readonly<Record<string, string | undefined>>;
  exists(path: string): boolean;
}

const thisComputer: Computer = { platform: process.platform, env: process.env, exists: existsSync };

const linuxNames = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"];
const macApps = ["Google Chrome", "Chromium", "Microsoft Edge"];
const windowsPrograms = ["Google\\Chrome\\Application\\chrome.exe", "Chromium\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"];

function installedAt({ platform, env }: Computer): string[] {
  if (platform === "win32") {
    const folders = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter((folder) => folder !== undefined);
    return windowsPrograms.flatMap((program) => folders.map((folder) => `${folder}\\${program}`));
  }
  if (platform === "darwin") {
    return macApps.flatMap((name) => ["/Applications", `${env.HOME ?? ""}/Applications`].map((folder) => `${folder}/${name}.app/Contents/MacOS/${name}`));
  }
  const folders = (env.PATH ?? "").split(delimiter).filter((folder) => folder !== "");
  return linuxNames.flatMap((name) => folders.map((folder) => join(folder, name)));
}

export function findBrowser(computer: Computer = thisComputer): string {
  const named = computer.env.STATO_BROWSER;
  if (named !== undefined && named !== "") {
    if (!computer.exists(named)) throw new Error(`STATO_BROWSER names ${named}, and there is no such file.`);
    return named;
  }
  const found = installedAt(computer).find((path) => computer.exists(path));
  if (found !== undefined) return found;
  throw new Error("No Chrome, Edge or Chromium was found on this computer. Install one, or set the environment variable STATO_BROWSER to the path of its program.");
}

export function whyNotStarted(program: string, said: string): string {
  if (/running as root/i.test(said)) {
    return `${program} does not run as root, because its sandbox does not work there. Run this command as another user.`;
  }
  if (/no usable sandbox|setuid sandbox|failed to move to new namespace/i.test(said)) {
    return [
      `Linux does not let ${program} make its sandbox, and stato look does not run a browser without one.`,
      "Install Chrome or Chromium from its own package, which brings the permission, and name it in STATO_BROWSER if another is found first.",
      "Or allow it for every program until the next start of the computer: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0",
    ].join("\n");
  }
  const lines = said.trim().split("\n").slice(-5).join("\n");
  return `${program} stopped before it was done.${lines === "" ? "" : ` It said:\n${lines}`}`;
}

const startLimit = 20_000;

const switches = [
  "--headless",
  "--remote-debugging-pipe",
  "--no-first-run",
  "--no-default-browser-check",
  "--no-startup-window",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-extensions",
  "--disable-sync",
  "--hide-scrollbars",
  "--mute-audio",
  "--password-store=basic",
  "--use-mock-keychain",
];

function stopped(child: ChildProcess): Promise<void> {
  return child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : new Promise((done) => child.once("exit", () => done()));
}

export async function openBrowser(): Promise<Browser> {
  const program = findBrowser();
  const profile = await mkdtemp(join(tmpdir(), "stato-look-"));
  const child = spawn(program, [...switches, `--user-data-dir=${profile}`], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  const [, , said, input, output] = child.stdio as unknown as [null, null, Readable, Writable, Readable];
  const waiting = new Map<number, { done(result: unknown): void; fail(error: Error): void }>();
  const listeners = new Map<string, (message: Message) => void>();
  let stderr = "";
  let ended: Error | undefined;
  let last = 0;

  const end = (error: Error): void => {
    ended ??= error;
    for (const { fail } of waiting.values()) fail(ended);
    waiting.clear();
  };
  said.setEncoding("utf8").on("data", (text: string) => {
    stderr = (stderr + text).slice(-8000);
  });
  child.once("error", (error) => end(new Error(`${program} did not start: ${error.message}`)));
  child.once("close", () => end(new Error(whyNotStarted(program, stderr))));
  // The pipe breaks when the browser stops, which "close" reports.
  input.on("error", () => {});
  output.on("error", () => {});

  const receive = (message: Message): void => {
    if (message.id === undefined) {
      listeners.get(message.sessionId ?? "")?.(message);
      return;
    }
    const call = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error === undefined) call?.done(message.result);
    else call?.fail(new Error(message.error.message));
  };
  let rest = "";
  output.setEncoding("utf8").on("data", (text: string) => {
    const messages = (rest + text).split("\0");
    rest = messages.pop() ?? "";
    for (const message of messages) receive(JSON.parse(message) as Message);
  });

  const send = <Result>(method: string, params: Params = {}, sessionId?: string): Promise<Result> =>
    new Promise((done, fail) => {
      if (ended !== undefined) {
        fail(ended);
        return;
      }
      last += 1;
      waiting.set(last, { done: done as (result: unknown) => void, fail });
      input.write(`${JSON.stringify({ id: last, method, params, sessionId })}\0`);
    });

  const close = async (): Promise<void> => {
    const timer = setTimeout(() => child.kill("SIGKILL"), 3000);
    await send("Browser.close").catch(() => {});
    if (child.pid !== undefined) await stopped(child);
    clearTimeout(timer);
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };

  try {
    const late = pause(startLimit, false).then(() => {
      throw new Error(`${program} did not answer in ${startLimit / 1000} seconds.`);
    });
    await Promise.race([send("Browser.getVersion"), late]);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    async visitor() {
      const { browserContextId } = await send<{ browserContextId: string }>("Target.createBrowserContext");
      const sessions: string[] = [];
      return {
        async tab() {
          const { targetId } = await send<{ targetId: string }>("Target.createTarget", { url: "about:blank", browserContextId, newWindow: true });
          const { sessionId } = await send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
          const handlers = new Map<string, ((event: never) => void)[]>();
          sessions.push(sessionId);
          listeners.set(sessionId, ({ method = "", params }) => {
            for (const handler of handlers.get(method) ?? []) handler(params as never);
          });
          return {
            frame: targetId,
            send: (method, params) => send(method, params, sessionId),
            on: (method, listener) => void handlers.set(method, [...(handlers.get(method) ?? []), listener]),
          };
        },
        close: async () => {
          for (const session of sessions) listeners.delete(session);
          await send("Target.disposeBrowserContext", { browserContextId });
        },
      };
    },
    close,
  };
}
