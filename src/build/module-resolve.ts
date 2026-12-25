import type { ResolveFnOutput, ResolveHookSync } from "node:module";

const ownModule = /^\.\.?\/.*-[A-Z0-9]{8}\.mjs$/;
const packageName = /^[^./\\#]/;

export function serverModuleResolver(folder: string): ResolveHookSync {
  const packages = new Map<string, ResolveFnOutput>();
  return (specifier, context, next) => {
    const { parentURL, conditions, importAttributes } = context;
    if (parentURL?.startsWith(folder) !== true) return next(specifier, context);
    if (ownModule.test(specifier)) return { url: new URL(specifier, parentURL).href, format: "module", shortCircuit: true };
    if (!packageName.test(specifier) || Object.keys(importAttributes).length > 0) return next(specifier, context);
    const key = [specifier, ...conditions].join("\n");
    const found = packages.get(key) ?? { ...next(specifier, context), shortCircuit: true };
    packages.set(key, found);
    return found;
  };
}
