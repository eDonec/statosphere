import type { Plugin } from "esbuild";

export type CspDirectives = Readonly<Record<string, string | false>>;

export interface Budgets {
  component: number;
  pageJs: number;
  pageHtml: number;
  captures: number;
}

export interface LoadOptions {
  visibleMargin: string;
  idleTimeout: number;
}

export interface Config {
  site: string;
  base?: string;
  srcDir?: string;
  outDir?: string;
  publicDir?: string;
  assetsDir?: string;
  urls?: "directory" | "file";
  scripts?: "modules" | "inline";
  entry?: "inline" | "file";
  css?: "split" | "site";
  target?: string;
  csp?: CspDirectives | false;
  budgets?: Partial<Budgets>;
  redirects?: Readonly<Record<string, string>>;
  links?: "error" | "warn" | "off";
  load?: Partial<LoadOptions>;
  speculation?: boolean;
  esbuildPlugins?: readonly Plugin[];
  workers?: number | "auto";
}

export type ResolvedConfig = Required<Omit<Config, "load" | "budgets">> & { load: LoadOptions; budgets: Budgets };

export function defineConfig(config: Config): Config {
  return config;
}
