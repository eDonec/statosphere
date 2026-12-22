import { dirname } from "node:path";
import type { OnResolveOptions, OnResolveResult, Plugin, PluginBuild } from "esbuild";

type Callback = Parameters<PluginBuild["onResolve"]>[1];

interface Registered extends OnResolveOptions {
  callback: Callback;
}

interface Watched {
  resolvers: Registered[];
  altered: boolean;
}

export interface SiteResolve {
  plugins: readonly Plugin[];
  standard(): boolean;
  claim(specifier: string, importer: string): Promise<{ file: string | undefined } | undefined>;
}

const resolveOptions = ({ initialOptions }: PluginBuild): string =>
  JSON.stringify([initialOptions.resolveExtensions, initialOptions.preserveSymlinks, initialOptions.external]);

function fileOf(result: OnResolveResult): string | undefined {
  const failed = (result.errors?.length ?? 0) > 0;
  return failed || result.external === true || (result.namespace || "file") !== "file" ? undefined : result.path;
}

export function createSiteResolve(sitePlugins: readonly Plugin[]): SiteResolve {
  const watched = sitePlugins.map((): Watched => ({ resolvers: [], altered: false }));

  const plugins = sitePlugins.map((plugin, index): Plugin => ({
    ...plugin,
    async setup(build) {
      const own: Watched = { resolvers: [], altered: false };
      watched[index] = own;
      const before = resolveOptions(build);
      await plugin.setup({
        ...build,
        onResolve(options, callback) {
          build.onResolve(options, callback);
          own.resolvers.push({ ...options, callback });
        },
      });
      own.altered = resolveOptions(build) !== before;
    },
  }));

  return {
    plugins,
    standard: () => !watched.some(({ altered }) => altered),
    async claim(specifier, importer) {
      for (const { filter, namespace, callback } of watched.flatMap(({ resolvers }) => resolvers)) {
        if ((namespace || "file") !== "file" || !filter.test(specifier)) continue;
        let result: OnResolveResult | null | undefined;
        try {
          result = await callback({
            path: specifier,
            importer,
            namespace: "file",
            resolveDir: dirname(importer),
            kind: "import-statement",
            pluginData: undefined,
            with: {},
          });
        } catch {
          return { file: undefined };
        }
        if (!result) continue;
        if (result.path || result.external === true || (result.errors?.length ?? 0) > 0) return { file: fileOf(result) };
        return undefined;
      }
      return undefined;
    },
  };
}
