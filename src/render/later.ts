import { createHook, executionAsyncId } from "node:async_hooks";
import { createHash } from "node:crypto";
import { type Contents, isHeld } from "./changed.ts";

export interface Later<Owner> {
  ran(owner: Owner): void;
  end(): void;
}

const longest = 20;
const most = 500;
const ports = new Set(["MessagePort", "TickObject", "Microtask"]);

// What a statement still waits for belongs to that statement, which looks for itself.
export function follow<Owner>(look: (owner: Owner) => void): Later<Owner> {
  const owners = new Map<number, Owner>();
  let open: number[] = [];
  const hook = createHook({
    init(id) {
      const owner = owners.get(executionAsyncId());
      if (owner === undefined) open.push(id);
      else owners.set(id, owner);
    },
    after(id) {
      const owner = owners.get(id);
      if (owner !== undefined) look(owner);
    },
  }).enable();
  return {
    ran(owner) {
      const now = executionAsyncId();
      for (const id of open) if (id > now) owners.set(id, owner);
      open = [];
    },
    end: () => void hook.disable(),
  };
}

const active = (): number => process.getActiveResourcesInfo().filter((one) => !ports.has(one)).length;

export function hurried(): () => Promise<void> {
  const { setTimeout: wait, setInterval: repeat } = globalThis;
  const before = active();
  const soon = <Set extends typeof wait | typeof repeat>(set: Set): Set => new Proxy(set, { apply: (target, self, [run, ms, ...rest]: [() => void, number?, ...unknown[]]) => Reflect.apply(target, self, [run, Math.min(Number(ms) || 0, longest), ...rest]) as unknown });
  globalThis.setTimeout = soon(wait);
  globalThis.setInterval = soon(repeat);
  return async () => {
    for (const end = performance.now() + most; ; ) {
      await new Promise((done) => setImmediate(done));
      if (active() <= before || performance.now() > end) return;
      await new Promise((done) => wait(done, 5));
    }
  };
}

export function digestOf(contents: Contents): string {
  const places = new Map([...contents.keys()].map((one, at) => [one, at]));
  const text = (one: unknown): string => (isHeld(one) ? `#${places.get(one) ?? "?"}` : typeof one === "symbol" ? one.toString() : `${typeof one}:${Object.is(one, -0) ? "-0" : String(one)}`);
  const hash = createHash("sha256");
  for (const [from, held] of contents) hash.update(`${typeof from === "function" ? from.toString() : ""}[${held.map((one) => JSON.stringify(text(one))).join()}]`);
  return hash.digest("hex").slice(0, 16);
}
