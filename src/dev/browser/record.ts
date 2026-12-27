type Work = (this: unknown, ...args: unknown[]) => unknown;
type Undo = () => void;

interface Listening {
  type: string;
  capture: boolean;
  listener: unknown;
  wrapper: Work;
  owner: Recorder;
  undo: Undo;
  signal: AbortSignal | undefined;
}

interface Suspension {
  leave<T>(value?: T): T;
  back<T>(value?: T): T;
}

let current: Recorder | undefined;

interface Kept {
  key: string;
  first: string | undefined;
  read(): readonly unknown[];
  write(values: readonly unknown[]): void;
}

const textOf = (values: readonly unknown[]): string | undefined => {
  try {
    return JSON.stringify(values);
  } catch {
    return undefined;
  }
};

// An element, a socket or a function belongs to the instance that made it, so only plain data goes to the next one.
function isPlain(value: unknown, inside: readonly unknown[] = []): boolean {
  if (typeof value !== "object" || value === null) return typeof value !== "function" && typeof value !== "symbol";
  const prototype = Object.getPrototypeOf(value);
  if (inside.includes(value) || !(Array.isArray(value) || prototype === Object.prototype || prototype === null)) return false;
  return Object.values(value).every((entry) => isPlain(entry, [...inside, value]));
}

export class Recorder {
  readonly #undos = new Set<Undo>();
  readonly #kept: Kept[] = [];
  readonly #left = new Map<string, { first: string | undefined; values: readonly unknown[] }>();
  #disposed = false;

  get disposed(): boolean {
    return this.#disposed;
  }

  get size(): number {
    return this.#undos.size;
  }

  run<T>(work: () => T): T {
    const before = current;
    current = this;
    try {
      return work();
    } finally {
      current = before;
    }
  }

  bind<T>(fn: T): T {
    if (typeof fn !== "function") return fn;
    const owner = this;
    return function (this: unknown, ...args: unknown[]) {
      return owner.run(() => Reflect.apply(fn, this, args));
    } as T;
  }

  // For one call of an `async` function, which gives up its place at each `await` and takes it back after.
  enter(): Suspension {
    let before: Recorder | undefined;
    let inside = false;
    const back = <T>(value?: T): T => {
      if (!inside) before = current;
      inside = true;
      current = this;
      return value as T;
    };
    const leave = <T>(value?: T): T => {
      if (inside) current = before;
      inside = false;
      return value as T;
    };
    back();
    return { leave, back };
  }

  keep(key: string, first: readonly unknown[], read: Kept["read"], write: Kept["write"]): void {
    this.#kept.push({ key, first: textOf(first), read, write });
  }

  resume(from: Recorder): void {
    for (const { key, first, write } of this.#kept) {
      const left = from.#left.get(key);
      if (left !== undefined && first !== undefined && left.first === first && left.values.every((value) => isPlain(value))) this.run(() => write(left.values));
    }
  }

  add(undo: Undo): void {
    if (this.#disposed) undo();
    else this.#undos.add(undo);
  }

  drop(undo: Undo): void {
    this.#undos.delete(undo);
  }

  dispose(cleanup?: unknown): void {
    for (const { key, first, read } of this.#kept) this.#left.set(key, { first, values: read() });
    const errors: unknown[] = [];
    const attempt = (work: () => void): void => {
      try {
        work();
      } catch (error) {
        errors.push(error);
      }
    };
    if (typeof cleanup === "function") attempt(() => this.run(() => cleanup()));
    this.#disposed = true;
    for (const undo of [...this.#undos].reverse()) attempt(undo);
    this.#undos.clear();
    if (errors.length > 0) throw errors[0];
  }
}

export function $instance(): Recorder {
  return current ?? new Recorder();
}

export const attachRecorded = (attach: (root: Element) => unknown, root: Element): Undo => startRecorded(attach, root).dispose;

export function startRecorded(attach: (root: Element) => unknown, root: Element, old?: Recorder): { record: Recorder; dispose: Undo } {
  const record = new Recorder();
  let cleanup: unknown;
  try {
    cleanup = record.run(() => attach(root));
    if (old !== undefined) record.resume(old);
    root.setAttribute("data-enhanced", "");
  } catch (error) {
    reportError(error);
  }
  return { record, dispose: () => record.dispose(cleanup) };
}

type Patched = (native: Work, self: unknown, args: unknown[]) => unknown;

function patch(holder: Record<string, unknown> | undefined, name: string, call: Patched): Work | undefined {
  const native = holder?.[name] as Work | undefined;
  if (holder === undefined || typeof native !== "function") return undefined;
  holder[name] = new Proxy(native, { apply: call });
  return native;
}

function installTimers(scope: Record<string, unknown>, setters: readonly string[], clearers: readonly string[], repeating?: string): void {
  const forgets = new Map<number, Undo>();
  const [clear] = clearers.map((name) =>
    patch(scope, name, (native, self, args) => {
      forgets.get(Number(args[0]))?.();
      return Reflect.apply(native, self, args);
    }),
  );
  for (const name of setters) {
    patch(scope, name, (native, self, args) => {
      const owner = current;
      const [callback, ...rest] = args;
      if (owner === undefined || typeof callback !== "function") return Reflect.apply(native, self, args);
      const forget = (): void => {
        forgets.delete(id);
        owner.drop(undo);
      };
      const undo = (): void => {
        forget();
        clear?.call(scope, id);
      };
      const bound = owner.bind(callback as Work);
      const wrapper: Work = function (...given) {
        if (name !== repeating) forget();
        return Reflect.apply(bound, this, given);
      };
      const id = Reflect.apply(native, self, [wrapper, ...rest]) as number;
      forgets.set(id, forget);
      owner.add(undo);
      return id;
    });
  }
}

const listening = new WeakMap<object, Set<Listening>>();
const collected = new FinalizationRegistry<Undo>((drop) => drop());

const isObject = (value: unknown): value is Record<string, unknown> => (typeof value === "object" && value !== null) || typeof value === "function";

function captures(options: unknown): boolean {
  return isObject(options) ? Boolean(options.capture) : Boolean(options);
}

function findListening(target: object, type: unknown, listener: unknown, capture: boolean): Listening | undefined {
  for (const item of listening.get(target) ?? []) {
    if (item.type === String(type) && item.listener === listener && item.capture === capture) return item;
  }
  return undefined;
}

function installListeners(scope: Record<string, unknown>): void {
  const prototypeOf = (name: string): Record<string, unknown> | undefined => (scope[name] as { prototype: Record<string, unknown> } | undefined)?.prototype;
  const targets = prototypeOf("EventTarget");
  const add = targets?.addEventListener as Work;
  const remove = targets?.removeEventListener as Work;

  const forget = (target: object, item: Listening): void => {
    listening.get(target)?.delete(item);
    item.owner.drop(item.undo);
    collected.unregister(item.undo);
    if (item.signal !== undefined) remove.call(item.signal, "abort", item.undo);
  };
  // The record holds its target weakly, and so nothing made here may close over the target or its listener.
  const undoOf = (target: WeakRef<object>): Undo => {
    const undo = (): void => {
      const live = target.deref();
      const item = live === undefined ? undefined : [...(listening.get(live) ?? [])].find((candidate) => candidate.undo === undo);
      if (live === undefined || item === undefined) return;
      remove.call(live, item.type, item.wrapper, item.capture);
      forget(live, item);
    };
    return undo;
  };
  const dropOf = (owner: Recorder, undo: Undo): Undo => () => owner.drop(undo);

  const listen: Patched = (native, self, args) => {
    const target = (self ?? scope) as object;
    const [type, listener, options] = args;
    const capture = captures(options);
    if (findListening(target, type, listener, capture) !== undefined) return undefined;
    const owner = current;
    const { once, signal } = (isObject(options) ? options : {}) as { once?: unknown; signal?: AbortSignal };
    if (owner === undefined || !isObject(listener) || signal?.aborted === true) return Reflect.apply(native, self, args);
    const undo = undoOf(new WeakRef(target));
    const wrapper: Work = function (event) {
      if (once) forget(target, item);
      return owner.run(() => (typeof listener === "function" ? Reflect.apply(listener, this, [event]) : (listener as { handleEvent: Work }).handleEvent(event)));
    };
    const item: Listening = { type: String(type), capture, listener, wrapper, owner, undo, signal };
    Reflect.apply(native, self, [type, wrapper, ...args.slice(2)]);
    const items = listening.get(target) ?? new Set();
    listening.set(target, items.add(item));
    collected.register(target, dropOf(owner, undo), undo);
    if (signal !== undefined) add.call(signal, "abort", undo, { once: true });
    owner.add(undo);
    return undefined;
  };
  const unlisten: Patched = (native, self, args) => {
    const target = (self ?? scope) as object;
    const item = findListening(target, args[0], args[1], captures(args[2]));
    if (item === undefined) return Reflect.apply(native, self, args);
    forget(target, item);
    return Reflect.apply(native, self, [args[0], item.wrapper, ...args.slice(2)]);
  };
  patch(targets, "addEventListener", listen);
  patch(targets, "removeEventListener", unlisten);
  const queries = prototypeOf("MediaQueryList");
  patch(queries, "addListener", (_native, self, [listener]) => listen(add, self, ["change", listener]));
  patch(queries, "removeListener", (_native, self, [listener]) => unlisten(remove, self, ["change", listener]));
}

function after(made: object, name: string, then: () => void): void {
  const value: Work = function (...args) {
    const result = Reflect.apply(Reflect.get(Object.getPrototypeOf(made), name) as Work, this, args);
    then();
    return result;
  };
  Object.defineProperty(made, name, { value, configurable: true, writable: true });
}

function bindHandlers(made: object, native: { prototype: object }, owner: Recorder): void {
  for (const [name, { get, set }] of Object.entries(Object.getOwnPropertyDescriptors(native.prototype))) {
    if (!name.startsWith("on") || get === undefined || set === undefined) continue;
    let given: unknown;
    let bound: unknown;
    Object.defineProperty(made, name, {
      configurable: true,
      get: () => (get.call(made) === bound ? given : get.call(made)),
      set(value: unknown) {
        given = value;
        const call = owner.bind(value);
        // A socket's `close` event comes after dispose has closed it.
        bound = typeof call !== "function" ? call : function (this: unknown, ...args: unknown[]) {
          return owner.disposed ? undefined : Reflect.apply(call, this, args);
        };
        set.call(made, bound);
      },
    });
  }
}

type Constructor = (new (...args: unknown[]) => object) & { prototype: Record<string, Work>; CLOSED?: number };

function installConstructor(scope: Record<string, unknown>, name: string, end: string, record: (made: object, native: Constructor, owner: Recorder, undo: Undo) => void): void {
  const native = scope[name] as Constructor | undefined;
  if (typeof native !== "function") return;
  const wrapped: Constructor = new Proxy(native, {
    construct(target, args: unknown[], newTarget) {
      const owner = current;
      const from = newTarget === wrapped ? target : newTarget;
      if (owner === undefined) return Reflect.construct(target, args, from);
      const made = Reflect.construct(target, [owner.bind(args[0]), ...args.slice(1)].slice(0, args.length), from);
      const undo = (): void => {
        owner.drop(undo);
        target.prototype[end]?.call(made);
      };
      after(made, end, () => owner.drop(undo));
      record(made, target, owner, undo);
      return made;
    },
  });
  scope[name] = wrapped;
}

export function install(scope: Record<string, unknown>): void {
  installTimers(scope, ["setTimeout", "setInterval"], ["clearTimeout", "clearInterval"], "setInterval");
  installTimers(scope, ["requestAnimationFrame"], ["cancelAnimationFrame"]);
  installTimers(scope, ["requestIdleCallback"], ["cancelIdleCallback"]);
  const listen = (scope.EventTarget as { prototype: { addEventListener: Work } }).prototype.addEventListener;
  installListeners(scope);
  for (const name of ["IntersectionObserver", "ResizeObserver", "MutationObserver", "PerformanceObserver"]) {
    installConstructor(scope, name, "disconnect", (made, _native, owner, undo) => after(made, "observe", () => owner.add(undo)));
  }
  for (const [name, end] of [["WebSocket", "close"], ["EventSource", "close"], ["BroadcastChannel", "close"], ["Worker", "terminate"]] as const) {
    installConstructor(scope, name, end, (made, native, owner, undo) => {
      bindHandlers(made, native, owner);
      const ended = (): void => {
        if (native.CLOSED !== undefined && (made as { readyState?: number }).readyState === native.CLOSED) owner.drop(undo);
      };
      for (const type of ["close", "error"]) listen.call(made, type, ended);
      owner.add(undo);
    });
  }
}
