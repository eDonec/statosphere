import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeEach, describe, test } from "node:test";
import { repoRoot } from "./helpers/site.ts";

interface Recorder {
  readonly size: number;
  run<T>(work: () => T): T;
  bind<T>(fn: T): T;
  enter(): { leave<T>(value?: T): T; back<T>(value?: T): T };
  dispose(cleanup?: unknown): void;
}
interface RecordModule {
  Recorder: new () => Recorder;
  $instance(): Recorder;
  install(scope: object): void;
}

const { Recorder, $instance, install } = (await import(pathToFileURL(join(repoRoot, "src", "dev", "browser", "record.ts")).href)) as RecordModule;

type Work = (...args: unknown[]) => unknown;

function browser() {
  const pending = new Map<number, Work>();
  let last = 0;
  const set = (work: Work): number => {
    last += 1;
    pending.set(last, work);
    return last;
  };
  const clear = (id: number): void => {
    pending.delete(id);
  };
  class Target extends EventTarget {}
  class MediaQueryList extends Target {
    addListener(listener: () => void): void {
      EventTarget.prototype.addEventListener.call(this, "change", listener);
    }
    removeListener(listener: () => void): void {
      EventTarget.prototype.removeEventListener.call(this, "change", listener);
    }
  }
  class IntersectionObserver {
    static live = new Set<IntersectionObserver>();
    callback: Work;
    constructor(callback: Work) {
      this.callback = callback;
    }
    observe(): void {
      IntersectionObserver.live.add(this);
    }
    disconnect(): void {
      IntersectionObserver.live.delete(this);
    }
  }
  class WebSocket extends Target {
    static CLOSED = 3;
    readyState = 1;
    #message: Work | null = null;
    get onmessage(): Work | null {
      return this.#message;
    }
    set onmessage(value: Work | null) {
      this.#message = value;
    }
    receive(): void {
      this.#message?.call(this, "data");
    }
    close(): void {
      this.readyState = 3;
    }
  }
  const scope = {
    EventTarget: Target,
    MediaQueryList,
    IntersectionObserver,
    WebSocket,
    setTimeout: (work: Work, _delay?: number, ..._rest: unknown[]) => set(work),
    clearTimeout: clear,
    setInterval: (work: Work) => set(work),
    clearInterval: clear,
    requestAnimationFrame: (work: Work) => set(work),
    cancelAnimationFrame: clear,
  };
  install(scope);
  const fire = (id: number, once = true, ...args: unknown[]): void => {
    const work = pending.get(id);
    if (once) pending.delete(id);
    work?.(...args);
  };
  return { scope, pending, fire };
}

let page: ReturnType<typeof browser>;
let a: Recorder;
let b: Recorder;
beforeEach(() => {
  page = browser();
  a = new Recorder();
  b = new Recorder();
});

describe("the record of what an instance sets up", () => {
  test("the current instance is a stack: code of another instance run in the middle, thrown errors included, gives it back", () => {
    a.run(() => {
      assert.equal($instance(), a);
      b.run(() => assert.equal($instance(), b));
      assert.equal($instance(), a);
      assert.throws(() => b.run(() => { throw new Error("x"); }));
      assert.equal($instance(), a);
    });
    assert.notEqual($instance(), a);
  });

  test("a listener of one instance that triggers another's records each on its own", () => {
    const target = new page.scope.EventTarget();
    b.run(() => target.addEventListener("b", () => page.scope.setInterval(() => {})));
    a.run(() => target.addEventListener("a", () => {
      target.dispatchEvent(new Event("b"));
      page.scope.setInterval(() => {});
    }));
    target.dispatchEvent(new Event("a"));
    assert.deepEqual([a.size, b.size, page.pending.size], [2, 2, 2]);
    a.dispose();
    assert.equal(page.pending.size, 1);
    b.dispose();
    assert.equal(page.pending.size, 0);
  });

  test("code of no instance is passed through and not recorded", () => {
    const target = new page.scope.EventTarget();
    const seen: unknown[] = [];
    const listener = function (this: unknown): void { seen.push(this); };
    target.addEventListener("x", listener);
    page.scope.setInterval(listener);
    assert.equal([...page.pending.values()][0], listener);
    a.dispose();
    target.dispatchEvent(new Event("x"));
    assert.deepEqual(seen, [target]);
    target.removeEventListener("x", listener);
    target.dispatchEvent(new Event("x"));
    assert.equal(seen.length, 1);
  });

  test("dispose undoes in reverse order, after the cleanup it is given, and even when that throws", () => {
    const order: string[] = [];
    page.scope.WebSocket.prototype.close = () => { order.push("socket"); };
    page.scope.IntersectionObserver.prototype.disconnect = () => { order.push("observer"); };
    a.run(() => {
      new page.scope.WebSocket();
      new page.scope.IntersectionObserver(() => {}).observe();
    });
    assert.throws(() => a.dispose(() => { order.push("cleanup"); throw new Error("x"); }), /x/);
    assert.deepEqual(order, ["cleanup", "observer", "socket"]);
    assert.equal(a.size, 0);
  });

  test("an undo that throws does not keep the others from running, and the first error goes on", () => {
    let closed = 0;
    page.scope.WebSocket.prototype.close = () => {
      closed += 1;
      throw new Error(`close ${closed}`);
    };
    a.run(() => {
      page.scope.setInterval(() => {});
      new page.scope.WebSocket();
      new page.scope.WebSocket();
    });
    assert.throws(() => a.dispose(), /close 1/);
    assert.deepEqual([closed, page.pending.size, a.size], [2, 0, 0]);
  });

  test("a timer that fired or was cleared leaves the record, by either clear function, and a repeating one keeps one entry", () => {
    a.run(() => {
      const once = page.scope.setTimeout((...args) => assert.deepEqual(args, [1, 2]), 5);
      const cleared = page.scope.setTimeout(() => {});
      const repeating = page.scope.setInterval(() => {});
      assert.equal(a.size, 3);
      page.fire(once, true, 1, 2);
      page.scope.clearInterval(cleared);
      for (let i = 0; i < 3; i += 1) page.fire(repeating, false);
      assert.equal(a.size, 1);
      page.scope.clearTimeout(repeating);
      assert.equal(a.size, 0);
    });
  });

  test("a frame loop holds one entry, and a timer set by a timer's callback is the instance's", () => {
    const loop = (): void => { page.scope.requestAnimationFrame(loop); };
    a.run(loop);
    for (let id = 1; id < 5; id += 1) page.fire(id);
    assert.equal(a.size, 1);
    a.dispose();
    assert.equal(page.pending.size, 0);
  });

  test("a listener comes off with the author's function, a repeated one is ignored, and an object's `handleEvent` is read at each event", () => {
    const target = new page.scope.EventTarget();
    let calls = 0;
    const listener = (): void => { calls += 1; };
    const object = { handleEvent(): void { assert.equal(this, object); calls += 10; } };
    a.run(() => {
      target.addEventListener("x", listener);
      target.addEventListener("x", listener, { capture: false });
      target.addEventListener("x", listener, true);
      target.addEventListener("x", object);
    });
    assert.equal(a.size, 3);
    target.dispatchEvent(new Event("x"));
    assert.equal(calls, 12);
    target.removeEventListener("x", listener, { capture: true });
    target.removeEventListener("x", object);
    assert.equal(a.size, 1);
    object.handleEvent = () => { throw new Error("removed"); };
    target.dispatchEvent(new Event("x"));
    assert.equal(calls, 13);
    a.dispose();
    target.dispatchEvent(new Event("x"));
    assert.equal(calls, 13);
  });

  test("a listener with `once` that ran, one whose signal aborted and one given an aborted signal are not in the record", () => {
    const target = new page.scope.EventTarget();
    const stop = new AbortController();
    a.run(() => {
      target.addEventListener("x", () => {}, { once: true });
      target.addEventListener("y", () => {}, { signal: stop.signal });
      target.addEventListener("y", () => {}, { signal: AbortSignal.abort() });
    });
    assert.equal(a.size, 2);
    target.dispatchEvent(new Event("x"));
    assert.equal(a.size, 1);
    stop.abort();
    assert.equal(a.size, 0);
  });

  test("`addListener` and `removeListener` of a media query list are the `change` listener's", () => {
    const query = new page.scope.MediaQueryList();
    let calls = 0;
    const listener = (): void => { calls += 1; };
    a.run(() => {
      query.addListener(listener);
      query.addEventListener("change", listener);
    });
    query.dispatchEvent(new Event("change"));
    assert.deepEqual([calls, a.size], [1, 1]);
    query.removeListener(listener);
    query.dispatchEvent(new Event("change"));
    assert.deepEqual([calls, a.size], [1, 0]);
    a.run(() => query.addListener(listener));
    a.dispose();
    query.dispatchEvent(new Event("change"));
    assert.equal(calls, 1);
  });

  test("an observer is recorded while it observes, keeps its class and runs its callback as the instance", () => {
    const { IntersectionObserver } = page.scope;
    const prototype = Object.getOwnPropertyNames(IntersectionObserver.prototype);
    const made = a.run(() => new IntersectionObserver(() => $instance()));
    assert.ok(made instanceof IntersectionObserver);
    assert.equal(Object.getPrototypeOf(made), IntersectionObserver.prototype);
    assert.deepEqual(Object.getOwnPropertyNames(IntersectionObserver.prototype), prototype);
    assert.deepEqual(Object.keys(made), ["callback"]);
    assert.equal(made.callback(), a);
    const sizes = [a.size];
    for (const method of ["observe", "observe", "disconnect", "observe"] as const) {
      made[method]();
      sizes.push(a.size);
    }
    assert.deepEqual(sizes, [0, 1, 1, 0, 1]);
    a.dispose();
    assert.equal(IntersectionObserver.live.size, 0);
    class Mine extends IntersectionObserver {}
    assert.ok(a.run(() => new Mine(() => {})) instanceof Mine);
  });

  test("a socket is closed, its `onmessage` runs as the instance and reads back as written, and one that closed leaves the record", () => {
    const { WebSocket } = page.scope;
    const [one, two, three] = a.run(() => [new WebSocket(), new WebSocket(), new WebSocket()] as const);
    let seen: unknown;
    const handler = (): void => { seen = $instance(); };
    one.onmessage = handler;
    assert.equal(one.onmessage, handler);
    one.receive();
    assert.equal(seen, a);
    two.close();
    three.readyState = 3;
    three.dispatchEvent(new Event("close"));
    assert.equal(a.size, 1);
    a.dispose();
    assert.equal(one.readyState, 3);
  });

  test("a socket that opens itself again from `onclose` stops when its instance is replaced", async () => {
    class Socket extends EventTarget {
      static CLOSED = 3;
      static made = 0;
      readyState = 1;
      #closed: Work | null = null;
      constructor() {
        super();
        Socket.made += 1;
      }
      get onclose(): Work | null {
        return this.#closed;
      }
      set onclose(value: Work | null) {
        this.#closed = value;
      }
      close(): void {
        this.readyState = 3;
        setImmediate(() => this.#closed?.call(this));
      }
    }
    const scope = { EventTarget: class extends EventTarget {}, WebSocket: Socket };
    install(scope);
    const connect = (): void => {
      if (Socket.made < 10) new scope.WebSocket().onclose = connect;
    };
    a.run(connect);
    a.dispose();
    for (let i = 0; i < 20; i += 1) await new Promise((done) => setImmediate(done));
    assert.equal(Socket.made, 1);
    a.run(connect);
    for (let i = 0; i < 20; i += 1) await new Promise((done) => setImmediate(done));
    assert.equal(Socket.made, 2);
  });

  test("the code after an `await` is the instance's, and what runs in between is not", async () => {
    const seen: string[] = [];
    const name = (): string => ($instance() === a ? "a" : $instance() === b ? "b" : "none");
    const work = (record: Recorder, reject: boolean) => async (): Promise<void> => {
      const run = record.enter();
      try {
        seen.push(name());
        try {
          run.back(await run.leave(reject ? Promise.reject(new Error("x")) : 0));
        } catch {
          run.back();
        }
        seen.push(name());
      } finally {
        run.leave();
      }
    };
    b.run(() => {
      void work(a, true)();
      seen.push(name());
      void work(b, false)();
      seen.push(name());
    });
    seen.push(name());
    for (let i = 0; i < 4; i += 1) await Promise.resolve().then(() => seen.push(name()));
    assert.deepEqual(seen.slice(0, 5), ["a", "b", "b", "b", "none"]);
    assert.deepEqual(seen.slice(5).filter((x) => x !== "none").sort(), ["a", "b"]);
    assert.equal(seen.at(-1), "none");
  });

  test("what a disposed instance still sets up is undone at once", () => {
    const target = new page.scope.EventTarget();
    a.dispose();
    a.run(() => {
      page.scope.setInterval(() => {});
      target.addEventListener("x", () => assert.fail("the listener is off"));
      new page.scope.IntersectionObserver(() => {}).observe();
    });
    target.dispatchEvent(new Event("x"));
    assert.deepEqual([a.size, page.pending.size, page.scope.IntersectionObserver.live.size], [0, 0, 0]);
  });

  test("a browser without one of the constructors is left without it", () => {
    const scope = { EventTarget: class extends EventTarget {}, setTimeout: () => 1, clearTimeout: () => {} };
    install(scope);
    assert.deepEqual(Object.keys(scope), ["EventTarget", "setTimeout", "clearTimeout"]);
  });
});
