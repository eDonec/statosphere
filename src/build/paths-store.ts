export interface PathsEntry {
  params: Readonly<Record<string, string>>;
  props: unknown;
}

export interface PathsStore {
  has(route: string, module: object): boolean;
  run(route: string, module: object, compute: () => Promise<readonly PathsEntry[]>): Promise<readonly PathsEntry[]>;
  entry(route: string, module: object, index: number): PathsEntry | undefined;
}

interface Stored {
  module: object;
  entries: Promise<readonly PathsEntry[]>;
  done?: readonly PathsEntry[];
}

export function createPathsStore(): PathsStore {
  const stored = new Map<string, Stored>();
  return {
    has: (route, module) => stored.get(route)?.module === module,
    run(route, module, compute) {
      const found = stored.get(route);
      if (found !== undefined && found.module === module) return found.entries;
      const next: Stored = { module, entries: compute() };
      stored.set(route, next);
      next.entries.then(
        (entries) => {
          next.done = entries;
        },
        () => {
          if (stored.get(route) === next) stored.delete(route);
        },
      );
      return next.entries;
    },
    entry(route, module, index) {
      const found = stored.get(route);
      return found !== undefined && found.module === module ? found.done?.[index] : undefined;
    },
  };
}
