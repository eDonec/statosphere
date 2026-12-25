import type { SiteInfo } from "../build/protocol.ts";

export interface TestedComponent {
  id: string;
  name: string;
}

export interface TestedSite {
  root: string;
  info: SiteInfo;
}

let site: TestedSite | undefined;
const components = new WeakMap<object, TestedComponent>();
const names = new Map<string, string>();

export function setSite(found: TestedSite): void {
  site = found;
}

export function testedSite(): TestedSite {
  if (site === undefined) {
    throw new Error("statosphere/test works on modules its hook has compiled, and the hook is not registered or has compiled none. Run the tests with `node --import statosphere/register --test`.");
  }
  return site;
}

export function registerComponent(id: string, name: string, component: unknown): void {
  names.set(id, name);
  if (typeof component === "function") components.set(component, { id, name });
}

export function componentOf(component: object): TestedComponent | undefined {
  return components.get(component);
}

export function nameOf(id: string): string | undefined {
  return names.get(id);
}
