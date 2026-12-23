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

export function storeHelpers(stores: readonly StoreModel[], provides: boolean): string {
  const names = [
    ...(stores.some(({ persist }) => persist !== undefined) ? ["persist as $persist"] : []),
    ...(stores.some(({ reflect }) => reflect.length > 0) ? ["reflect as $reflect"] : []),
    ...(provides || stores.some(({ persist }) => persist === undefined) ? ["store as $store"] : []),
  ];
  return names.length === 0 ? "" : `import { ${names.join(", ")} } from "stato:helper/store";\n`;
}
