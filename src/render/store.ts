import { type RenderContext, stateOf } from "./context.ts";

interface StoreOptions {
  persist?: "local" | "session";
  key?: string;
  version?: number;
  reflect?: Readonly<Record<string, string>>;
}

// What the `reflect` script needs of one store: where its text is, its version, and each field with its attribute and first value.
export type Reflected = readonly [area: string | null, key: string, version: number, fields: readonly (readonly [field: string, attribute: string, value: unknown])[]];

const reflected = new WeakMap<object, Reflected>();

// One store serves every page a worker renders, so nothing may assign it during the build.
export function $store<T extends object>(initial: T, options: StoreOptions = {}): T {
  const store = Object.freeze({ ...initial });
  const { persist, key = "", version = 1, reflect } = options;
  if (reflect !== undefined) {
    const fields = Object.entries(reflect).map(([field, attribute]) => [field, attribute, (initial as Record<string, unknown>)[field]] as const);
    reflected.set(store, [persist === undefined ? null : `${persist}Storage`, key, version, fields]);
  }
  return store;
}

export function $reflects(ctx: RenderContext, ...stores: readonly object[]): void {
  for (const store of stores) {
    const found = reflected.get(store);
    if (found !== undefined) stateOf(ctx).reflected.add(JSON.stringify(found));
  }
}
