import type { Analysis } from "../analyse/index.ts";
import type { ComponentModel } from "../analyse/model.ts";
import { coreNames, corePrefix } from "./attach.ts";

type Models = ReadonlyMap<string, Analysis>;

const componentAt = (models: Models, file: string, name: string): ComponentModel | undefined => models.get(file)?.model.components.find((component) => component.name === name);

// The components that `component` may return, one for each form.
const coresOf = (models: Models, { core }: ComponentModel): { file: string; component: ComponentModel }[] => {
  if (core?.live !== true) return [];
  return coreNames(core).flatMap((name) => {
    const component = componentAt(models, core.file, name);
    return component?.live === true ? [{ file: core.file, component }] : [];
  });
};

// Whether the script of a component is given the ones that it returns, because one of them, however deep, has several forms.
export function isOpen(models: Models, component: ComponentModel, seen: ReadonlySet<ComponentModel> = new Set()): boolean {
  if (component.core?.live !== true || seen.has(component)) return false;
  return component.core.forms > 1 || coresOf(models, component).some((one) => isOpen(models, one.component, new Set([...seen, component])));
}

// The files whose components have several forms, each of which a page may need alone.
export const filesOfForms = (models: Models): string[] => [...models].flatMap(([file, { model }]) => (model.components.some(({ live, form }) => live && form > 0) ? [file] : []));

function reach(models: Models, file: string, component: ComponentModel, isTaken: (component: ComponentModel) => boolean): { file: string; component: ComponentModel; cores: number[] }[] {
  const all = [{ file, component, cores: [] as number[] }];
  for (const one of all) {
    if (!isOpen(models, one.component)) continue;
    const forms = coresOf(models, one.component);
    for (const next of forms) {
      if ((one.component.core?.forms ?? 1) > 1 && !isTaken(next.component)) continue;
      const known = all.findIndex(({ component }) => component === next.component);
      one.cores.push(known < 0 ? all.push({ ...next, cores: [] }) - 1 : known);
    }
  }
  return all;
}

// Whether the first one is also one that stands inside.
const comesBack = (all: readonly { cores: readonly number[] }[]): boolean => all.some(({ cores }) => cores.includes(0));

// The ids of the forms inside `component` that a page shows, or undefined where there is nothing to choose.
export function formsShown(models: Models, file: string, name: string, shown: ReadonlySet<string>): string[] | undefined {
  const component = componentAt(models, file, name);
  if (component === undefined || !isOpen(models, component)) return undefined;
  const all = reach(models, file, component, ({ id }) => shown.has(id));
  return all.slice(comesBack(all) ? 0 : 1).map((one) => one.component.id).sort();
}

// A module that starts `component` with the forms that stand inside it, all of them where no page says which.
export function composed(models: Models, file: string, name: string, shown: ReadonlySet<string> | undefined): string | undefined {
  const component = componentAt(models, file, name);
  if (component === undefined || !isOpen(models, component)) return undefined;
  const all = reach(models, file, component, ({ id }) => shown === undefined || shown.has(id));
  const imports = all.map((one, index) => `import { $${one.component.name} as $a${index} } from ${JSON.stringify(`${corePrefix}${one.file}#${one.component.name}`)};\n`);
  const locals = all.map((one, index) => ((index > 0 || comesBack(all)) && isOpen(models, one.component) ? `$b${index}` : `$a${index}`));
  const start = (index: number): string => {
    const list = `[${all[index]?.cores.map((core) => locals[core]).join(", ")}]`;
    return all[index]?.component.inner === true ? `($root, $link) => $a${index}($root, $link, ${list})` : `($root) => $a${index}($root, ${list})`;
  };
  const inner = locals.flatMap((local, index) => (local.startsWith("$b") ? [`const ${local} = ${start(index)};\n`] : []));
  return `${imports.join("")}${inner.join("")}export default ${locals[0] === "$b0" ? "$b0" : start(0)};\n`;
}
