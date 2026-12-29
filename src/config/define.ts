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

interface CommonConfig {
  outDir?: string;
  assetsDir?: string;
  css?: "split" | "site";
  target?: string;
  load?: Partial<LoadOptions>;
  esbuildPlugins?: readonly Plugin[];
}

export type SpeculationMode = "prefetch" | "prerender";
export type Speculation = boolean | "prerender" | { mode: SpeculationMode; except?: readonly string[] };

export interface SiteConfig extends CommonConfig {
  site: string;
  base?: string;
  srcDir?: string;
  publicDir?: string;
  urls?: "directory" | "file";
  scripts?: "modules" | "inline";
  entry?: "inline" | "file";
  csp?: CspDirectives | false;
  budgets?: Partial<Budgets>;
  redirects?: Readonly<Record<string, string>>;
  links?: "error" | "warn" | "off";
  speculation?: Speculation;
  workers?: number | "auto";
}

export interface LibraryConfig extends CommonConfig {
  library: { entries: Readonly<Record<string, string>>; mount?: boolean };
  scripts?: "modules";
  budgets?: Partial<Pick<Budgets, "component">>;
}

export type Config = SiteConfig | LibraryConfig;

export interface Library {
  entries: Readonly<Record<string, string>>;
  mount?: boolean;
  name: string;
}

export type ResolvedConfig = Required<Omit<SiteConfig, "load" | "budgets">> & { load: LoadOptions; budgets: Budgets; library?: Library };

export function defineConfig(config: Config): Config {
  return config;
}
