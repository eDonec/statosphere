import type { ResolveHookSync } from "node:module";

const ownModule = /^\.\.?\/.*-[A-Z0-9]{8}\.mjs$/;

export function serverModuleResolver(folder: string): ResolveHookSync {
  return (specifier, context, next) => {
    const { parentURL } = context;
    if (parentURL?.startsWith(folder) !== true || !ownModule.test(specifier)) return next(specifier, context);
    return { url: new URL(specifier, parentURL).href, format: "module", shortCircuit: true };
  };
}
