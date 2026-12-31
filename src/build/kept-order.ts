import type { Metafile, OutputFile } from "esbuild";

interface Bundled {
  metafile: Metafile;
  outputFiles: readonly OutputFile[];
}

type Import = Metafile["outputs"][string]["imports"][number] & { with?: Record<string, string> };

const linkOf = ({ path, kind, external, with: given }: Import, nameOf: (path: string) => string): string => `${external === true ? path : nameOf(path)} ${kind} ${external === true} ${given !== undefined}`;
const same = (path: string): string => path;
const importsOf = ({ inputs }: Metafile): string[] => Object.entries(inputs).map(([module, { imports }]) => [module, ...imports.map((one) => linkOf(one, same))].join());

export const textsKey = ({ metafile, outputFiles }: Bundled): string =>
  [
    ...importsOf(metafile),
    ...Object.entries(metafile.outputs).map(([output, { entryPoint, inputs, imports }]) => [output, entryPoint, ...Object.keys(inputs), ...imports.map((one) => linkOf(one, same))].join()),
    ...outputFiles.map(({ path, hash }) => `${path} ${hash}`),
  ].join("\n");

export function orderKey(metafile: Metafile, atLoad: (module: string) => string): string {
  const names = new Map(Object.entries(metafile.outputs).map(([output, { entryPoint = "", inputs }]) => [output, `${entryPoint}:${Object.keys(inputs).join()}`]));
  return [
    ...importsOf(metafile),
    ...Object.entries(metafile.outputs).map(([output, { inputs, imports }]) => [names.get(output), ...Object.keys(inputs).map((module) => `${module} ${atLoad(module)}`), ...imports.map((one) => linkOf(one, (path) => names.get(path) ?? path))].join()),
  ].join("\n");
}
