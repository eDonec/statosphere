/**
 * A value that changes in the browser. What reads it on the page follows each change.
 *
 * Write it as `let` at the top level of a component and change it by assignment, only in client code such as a handler or an effect. Replace an array or an object, never mutate it: `rows = [...rows, row]`.
 *
 * Without a first value it is `undefined`.
 *
 * More: `npx statosphere guide state`.
 *
 * @example
 * ```tsx
 * let chosen = $state<string>();
 * ```
 */
declare function $state<T = never>(): T | undefined;
/**
 * A value that changes in the browser. What reads it on the page follows each change.
 *
 * Write it as `let` at the top level of a component and change it by assignment, only in client code such as a handler or an effect. Replace an array or an object, never mutate it: `rows = [...rows, row]`.
 *
 * More: `npx statosphere guide state`.
 *
 * @example
 * ```tsx
 * let count = $state(0);
 *
 * <button type="button" onClick={() => (count += 1)}>{count}</button>
 * ```
 */
declare function $state<T = never>(initial: NoInfer<T>): T;
/**
 * A value that changes in the browser. What reads it on the page follows each change.
 *
 * Write it as `let` at the top level of a component and change it by assignment, only in client code such as a handler or an effect. Replace an array or an object, never mutate it: `rows = [...rows, row]`.
 *
 * More: `npx statosphere guide state`.
 *
 * @example
 * ```tsx
 * let count = $state(0);
 *
 * <button type="button" onClick={() => (count += 1)}>{count}</button>
 * ```
 */
declare function $state<T, Inferred>(initial: T): NoInfer<T>;

/**
 * A value computed from state, which follows it.
 *
 * Write it as `const` at the top level of a component and give it an expression, not a function. Never change its value in place: write `shown.toReversed()`, not `shown.reverse()`.
 *
 * More: `npx statosphere guide state`.
 *
 * @example
 * ```tsx
 * const total = $derived(price * count);
 * ```
 */
declare function $derived<T>(value: T): T;

/**
 * Runs code in the browser when the component starts, and again after each change of the state it reads.
 *
 * It takes no list of dependencies. A function that it returns runs before the next run and when a condition hides the component, so stop timers and listeners there. For a value made from state use `$derived`.
 *
 * More: `npx statosphere guide effects`.
 *
 * @example
 * ```tsx
 * $effect(() => {
 *   if (!playing) return;
 *   const timer = setInterval(() => (seconds += 1), 1000);
 *   return () => clearInterval(timer);
 * });
 * ```
 */
declare function $effect(run: (() => void) | (() => () => void)): void;

/**
 * Runs code in the browser once, when the component starts. It may be `async`.
 *
 * It has no cleanup. For what has to be stopped, or has to follow state, use `$effect`.
 *
 * More: `npx statosphere guide effects`.
 *
 * @example
 * ```tsx
 * $client(() => {
 *   wide = matchMedia("(min-width: 60rem)").matches;
 * });
 * ```
 */
declare function $client(run: (() => void) | (() => Promise<void>)): void;

/**
 * An element of the component, for client code. Give it to one element with `ref={name}`.
 *
 * Read the element itself, `field.focus()`, with no `.current`, and only in client code. On an element in a loop use `$ref.all`.
 *
 * More: `npx statosphere guide effects`.
 *
 * @example
 * ```tsx
 * const field = $ref<HTMLInputElement>();
 *
 * <input ref={field} />
 * <button type="button" onClick={() => field.focus()}>Search</button>
 * ```
 */
declare const $ref: {
  <T extends Element>(): T;
  /**
   * The elements of a loop that have this `ref`, as an array in document order. Read it only in client code.
   *
   * More: `npx statosphere guide effects`.
   *
   * @example
   * ```tsx
   * const tabs = $ref.all<HTMLButtonElement>();
   *
   * {names.map((name) => <button type="button" ref={tabs}>{name}</button>)}
   * ```
   */
  all<T extends Element>(): T[];
};

/**
 * An id that is unique in the page, for `id`, `for` and `aria-controls`. Call it in the body of a component.
 *
 * More: `npx statosphere guide state`.
 *
 * @example
 * ```tsx
 * const field = $id();
 *
 * <label for={field}>Name</label>
 * <input id={field} />
 * ```
 */
declare function $id(): string;

/** `true` on the dev server, `false` in a build. */
declare const $dev: boolean;

/**
 * Fetches data in the browser, and keeps the loading state, the error and the order of the answers right.
 *
 * Write it as `const` at the top level of a component. It fetches when the component starts and again when state that the fetcher reads changes. Throw in the fetcher for an HTTP error, since `fetch` does not.
 *
 * More: `npx statosphere guide data`.
 *
 * @example
 * ```tsx
 * const seats = $resource(
 *   async ({ signal }) => {
 *     const response = await fetch(`/api/seats/${room}.json`, { signal });
 *     if (!response.ok) throw new Error(`The server answered ${response.status}`);
 *     return (await response.json()) as Seat[];
 *   },
 *   { initial: [] },
 * );
 * ```
 */
declare function $resource<T>(
  fetcher: (request: {
    /** Aborted when a newer request replaces this one. Pass it to `fetch`. */
    readonly signal: AbortSignal;
  }) => Promise<T>,
  options: {
    /** The value in the HTML, until the first answer. */
    readonly initial: T;
    /**
     * `"attach"` fetches when the component starts and when state it reads changes. `"manual"` fetches only on `refresh()`.
     *
     * @default "attach"
     */
    readonly when?: "attach" | "manual";
  },
): {
  /** The last answer, or `initial` before the first. */
  readonly value: T;
  /** Whether a request is under way. */
  readonly loading: boolean;
  /** What the last request threw, or `undefined`. A failed request keeps the last `value`. */
  readonly error: unknown;
  /** Fetches again. It can be a handler as it is: `onClick={seats.refresh}`. */
  readonly refresh: () => void;
};
/**
 * Fetches data in the browser, and keeps the loading state, the error and the order of the answers right.
 *
 * Write it as `const` at the top level of a component. It fetches when the component starts and again when state that the fetcher reads changes. Throw in the fetcher for an HTTP error, since `fetch` does not. Without `initial` its `value` is `undefined` until the first answer.
 *
 * More: `npx statosphere guide data`.
 *
 * @example
 * ```tsx
 * const seats = $resource(
 *   async ({ signal }) => {
 *     const response = await fetch(`/api/seats/${room}.json`, { signal });
 *     if (!response.ok) throw new Error(`The server answered ${response.status}`);
 *     return (await response.json()) as Seat[];
 *   },
 * );
 * ```
 */
declare function $resource<T>(
  fetcher: (request: {
    /** Aborted when a newer request replaces this one. Pass it to `fetch`. */
    readonly signal: AbortSignal;
  }) => Promise<T>,
  options?: {
    /**
     * `"attach"` fetches when the component starts and when state it reads changes. `"manual"` fetches only on `refresh()`.
     *
     * @default "attach"
     */
    readonly when?: "attach" | "manual";
  },
): {
  /** The last answer, or `undefined` before the first. */
  readonly value: T | undefined;
  /** Whether a request is under way. */
  readonly loading: boolean;
  /** What the last request threw, or `undefined`. A failed request keeps the last `value`. */
  readonly error: unknown;
  /** Fetches again. It can be a handler as it is: `onClick={seats.refresh}`. */
  readonly refresh: () => void;
};

/**
 * A value that a component gives to everything inside it, without passing it through props.
 *
 * Declare it at the top of a module and export it. Give the value with its `Provider` and read it with `$use`. Readers cannot assign it: for state that they change use `$context.live`. `fallback` is the value where no provider is above. Without one the build stops there.
 *
 * More: `npx statosphere guide shared`.
 *
 * @example
 * ```tsx
 * export const Texts = $context<{ greeting: string }>();
 *
 * <Texts.Provider value={{ greeting: "Hello" }}>{children}</Texts.Provider>
 * ```
 */
declare const $context: {
  <T>(fallback?: T): {
    /** Gives `value` to everything inside it that reads the context with `$use`. */
    readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
  };
  /**
   * A context whose fields the components inside read and change. Each provider has state of its own.
   *
   * Readers can assign a field that is a `$state` of the component with the provider. Any other field is read-only.
   *
   * More: `npx statosphere guide shared`.
   *
   * @example
   * ```tsx
   * export const Tabs = $context.live<{ active: string }>();
   *
   * let active = $state("one");
   *
   * <Tabs.Provider value={{ active }}>{children}</Tabs.Provider>
   * ```
   */
  live<T>(): {
    /** Gives the fields of `value` to everything inside it. Write the object in place: `value={{ open }}`. */
    readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
  };
};

/**
 * Reads a context, from the nearest provider around the component.
 *
 * Of a live context read the fields, `tabs.active`, and do not destructure it.
 *
 * More: `npx statosphere guide shared`.
 *
 * @example
 * ```tsx
 * const { greeting } = $use(Texts);
 * const tabs = $use(Tabs);
 * ```
 */
declare function $use<T>(context: {
  readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
}): T;

/**
 * State for the whole page, for components with no parent in common or for values that outlast the page.
 *
 * Declare it at the top of a module and export it. Read and assign its fields: `cart.items = [...cart.items, item]`. Replace a field, never mutate it. The HTML shows the first value, and a stored one is put in when the script starts.
 *
 * More: `npx statosphere guide shared`.
 *
 * @example
 * ```ts
 * export const cart = $store(
 *   { items: [] as Item[] },
 *   { persist: "local", key: "shop-cart", version: 1 },
 * );
 * ```
 */
declare function $store<T extends object>(
  initial: T,
  options?: {
    /** Keeps the fields in the browser: `"local"` for good and across tabs, `"session"` for one tab. Needs a `key`. */
    readonly persist?: "local" | "session";
    /** The name in the browser's storage. Choose one that is unique on the domain. */
    readonly key?: string;
    /**
     * The version of the shape of the store. Raise it when the shape changes, and give `migrate`.
     *
     * @default 1
     */
    readonly version?: number;
    /** Turns stored fields of an older version into those of this one. Without it older data is dropped. */
    readonly migrate?: (old: unknown, version: number) => T;
    /** Writes fields to attributes of `<html>` before the first paint, for CSS: `{ mode: "data-theme" }`. Use it for a theme, so that nothing flashes. */
    readonly reflect?: { readonly [Field in keyof T]?: `data-${string}` };
  },
): T;
