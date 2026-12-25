import { sameSurface, type Surface, surfaceOf } from "../compiler/analyse/surface.ts";
import { isSiteModule } from "../compiler/plugin.ts";
import type { Session } from "../compiler/ts/session.ts";

export interface Surfaces {
  change(changed: readonly string[], moved: readonly string[], recompiled: boolean): ReadonlySet<string>;
}

export function createSurfaces(session: Session): Surfaces {
  let generation = session.generation();
  let reread = false;
  const noticed = new Set<string>();

  const read = (path: string): Surface | undefined => {
    try {
      return surfaceOf(session.tree(path));
    } catch {
      return undefined;
    }
  };

  const forget = (all: boolean): void => {
    reread = all;
    noticed.clear();
  };

  return {
    change(changed, moved, recompiled) {
      if (session.generation() !== generation) forget(true);
      const start = session.generation();
      const trusted = recompiled ? [] : changed.filter((path) => isSiteModule(path) && (!reread || noticed.has(path)));
      const before = new Map(trusted.map((path) => [path, read(path)]));
      session.changed(changed, moved);
      generation = session.generation();
      const steady = moved.length === 0 && generation === start + (changed.length > 0 ? 1 : 0);
      if (recompiled || !steady) forget(!recompiled);
      for (const path of changed) noticed.add(path);
      if (!steady) return new Set();
      return new Set(
        trusted.filter((path) => {
          const [old, now] = [before.get(path), read(path)];
          return old !== undefined && now !== undefined && sameSurface(old, now);
        }),
      );
    },
  };
}
