export interface CachedModule {
  typed: boolean;
  imports: readonly string[];
  trees: readonly string[];
}

export interface ModelCache<T extends CachedModule> {
  get(file: string): T | undefined;
  set(file: string, module: T): void;
  imported(file: string): boolean;
  invalidate(files: readonly string[], hidden?: ReadonlySet<string>): void;
  clear(): void;
}

export function createModelCache<T extends CachedModule>(): ModelCache<T> {
  const modules = new Map<string, T>();
  return {
    get: (file) => modules.get(file),
    set: (file, module) => {
      modules.set(file, module);
    },
    invalidate(files, hidden = new Set()) {
      const importers = new Map<string, string[]>();
      for (const [file, module] of modules) {
        for (const imported of module.imports) {
          const list = importers.get(imported);
          if (list === undefined) importers.set(imported, [file]);
          else list.push(file);
        }
      }
      const changed = new Set(files);
      const seen = new Set(files.filter((file) => !hidden.has(file)));
      for (const file of seen) for (const importer of importers.get(file) ?? []) seen.add(importer);
      for (const [file, module] of modules) {
        if (changed.has(file) || (module.typed && seen.has(file)) || module.trees.some((other) => changed.has(other))) modules.delete(file);
      }
    },
    imported: (file) => modules.has(file) || [...modules.values()].some((module) => module.imports.includes(file)),
    clear: () => modules.clear(),
  };
}
