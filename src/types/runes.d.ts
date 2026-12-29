declare function $state<T, Skipped>(initial: never): T;
declare function $state<Skips, OneArgument, T = never>(initial: NoInfer<T>): T;
declare function $state(initial: boolean): boolean;
declare function $state<T, Inferred>(initial: T & (string | number)): [T] extends [infer Whole] ? Whole : never;
declare function $state<T>(initial: T): T;
declare function $state<T>(): T | undefined;

declare function $derived<T>(value: T): T;

declare function $effect(run: (() => void) | (() => () => void)): void;

declare function $client(run: (() => void) | (() => Promise<void>)): void;

declare const $ref: {
  <T extends Element>(): T;
  all<T extends Element>(): T[];
};

declare function $id(): string;

declare const $dev: boolean;

declare function $resource<T>(
  fetcher: (request: { readonly signal: AbortSignal }) => Promise<T>,
  options: { readonly initial: T; readonly when?: "attach" | "manual" },
): {
  readonly value: T;
  readonly loading: boolean;
  readonly error: unknown;
  readonly refresh: () => void;
};
declare function $resource<T>(
  fetcher: (request: { readonly signal: AbortSignal }) => Promise<T>,
  options?: { readonly when?: "attach" | "manual" },
): {
  readonly value: T | undefined;
  readonly loading: boolean;
  readonly error: unknown;
  readonly refresh: () => void;
};

declare const $context: {
  <T>(fallback?: T): {
    readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
  };
  live<T>(): {
    readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
  };
};

declare function $use<T>(context: {
  readonly Provider: (props: { value: T; children?: import("../../dist/index.js").Children }) => JSX.Element;
}): T;

declare function $store<T extends object>(
  initial: T,
  options?: {
    readonly persist?: "local" | "session";
    readonly key?: string;
    readonly version?: number;
    readonly migrate?: (old: unknown, version: number) => T;
    readonly reflect?: { readonly [Field in keyof T]?: `data-${string}` };
  },
): T;
