export interface CachedModule {
  typed: boolean;
  imports: readonly string[];
}

export interface ModelCache<T extends CachedModule> {
  get(file: string): T | undefined;
  set(file: string, module: T): void;
  imported(file: string): boolean;
  invalidate(files: readonly string[]): void;
  clear(): void;
}

export function createModelCache<T extends CachedModule>(): ModelCache<T> {
  const modules = new Map<string, T>();
  return {
    get: (file) => modules.get(file),
    set: (file, module) => {
      modules.set(file, module);
    },
    invalidate(files) {
      const importers = new Map<string, string[]>();
      for (const [file, module] of modules) {
        for (const imported of module.imports) {
          const list = importers.get(imported);
          if (list === undefined) importers.set(imported, [file]);
          else list.push(file);
        }
      }
      const seen = new Set(files);
      for (const file of seen) for (const importer of importers.get(file) ?? []) seen.add(importer);
      const changed = new Set(files);
      for (const file of seen) if (changed.has(file) || modules.get(file)?.typed === true) modules.delete(file);
    },
    imported: (file) => modules.has(file) || [...modules.values()].some((module) => module.imports.includes(file)),
    clear: () => modules.clear(),
  };
}
