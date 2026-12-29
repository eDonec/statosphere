import type { ResolveHookSync } from "node:module";
import { fileURLToPath } from "node:url";
import { onlyTheSiteHas, packageFrom } from "../compiler/package-from.ts";

const ownModule = /^\.\.?\/.*-[A-Z0-9]{8}\.mjs$/;

export function serverModuleResolver(folder: string): ResolveHookSync {
  return (specifier, context, next) => {
    const found = packageFrom(specifier, folder);
    if (found !== undefined) {
      try {
        return next(found.specifier, { ...context, parentURL: found.parentURL });
      } catch (error) {
        if (!onlyTheSiteHas(found.specifier, fileURLToPath(found.parentURL), fileURLToPath(folder))) throw error;
        return next(found.specifier, { ...context, parentURL: folder });
      }
    }
    const { parentURL } = context;
    if (parentURL?.startsWith(folder) !== true || !ownModule.test(specifier)) return next(specifier, context);
    return { url: new URL(specifier, parentURL).href, format: "module", shortCircuit: true };
  };
}
