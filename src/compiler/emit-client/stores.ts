import type { Range, StoreModel } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";

// Copies a range, with each `$store(…)` in it written as a call of the store helpers.
export function copyWithStores(out: Splice, stores: readonly StoreModel[], range: Range): void {
  let cursor = range.start;
  for (const { call, initial, persist, key, version, migrate, reflect } of stores) {
    if (call.start < range.start || range.end < call.end) continue;
    out.copy(cursor, call.start);
    if (reflect.length > 0) out.insert("$reflect(");
    out.insert(persist === undefined ? "$store(" : "$persist(");
    out.copy(initial.start, initial.end);
    if (persist !== undefined) {
      out.insert(`, () => ${persist}Storage, ${JSON.stringify(key)}, ${version}`);
      if (migrate !== undefined) {
        out.insert(", ");
        out.copy(migrate.start, migrate.end);
      }
    }
    out.insert(")");
    if (reflect.length > 0) out.insert(`, ${JSON.stringify(Object.fromEntries(reflect.map(({ field, attribute }) => [field, attribute])))})`);
    cursor = call.end;
  }
  out.copy(cursor, range.end);
}

export function helperImport(module: string, wanted: Readonly<Record<string, boolean>>): string {
  const names = Object.keys(wanted).filter((name) => wanted[name]);
  return names.length === 0 ? "" : `import { ${names.map((name) => `${name} as $${name}`).join(", ")} } from "stato:helper/${module}";\n`;
}

export function storeHelpers(stores: readonly StoreModel[], provides: boolean): string {
  return helperImport("store", {
    persist: stores.some(({ persist }) => persist !== undefined),
    reflect: stores.some(({ reflect }) => reflect.length > 0),
    store: provides || stores.some(({ persist }) => persist === undefined),
  });
}
