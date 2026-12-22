import { isDeepStrictEqual } from "node:util";
import type { Route } from "../router/routes.ts";
import type { DevChange } from "./events.ts";

export interface BuildState {
  routes: readonly Route[];
  shell: string;
  server: string;
  chunks: ReadonlyMap<string, string>;
  codes: ReadonlyMap<string, string>;
  stylesheets: ReadonlyMap<string, string>;
}

export function classify(before: BuildState, after: BuildState): DevChange[] {
  if (!isDeepStrictEqual(before.routes, after.routes) || before.shell !== after.shell) return [{ type: "reload" }];
  const changes: DevChange[] = [];
  const sheets = [...after.stylesheets].flatMap(([entry, to]) => {
    const from = before.stylesheets.get(entry);
    return from === undefined || from === to ? [] : [{ from, to }];
  });
  if (sheets.length > 0) changes.push({ type: "css", changes: sheets });
  const relinked = !isDeepStrictEqual([...before.stylesheets.keys()], [...after.stylesheets.keys()]);
  if (relinked || before.server !== after.server) changes.push({ type: "html" });
  const components = [...after.codes].flatMap(([id, code]) => {
    const previous = before.codes.get(id);
    return previous === undefined || previous === code ? [] : [{ id, url: after.chunks.get(id) ?? "", code }];
  });
  if (components.length > 0) changes.push({ type: "component", components });
  return changes;
}
