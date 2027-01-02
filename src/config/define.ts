import type { Plugin } from "esbuild";

/** Content Security Policy directives by name. `false` removes one of the default policy. */
export type CspDirectives = Readonly<Record<string, string | false>>;

/** Sizes in bytes after gzip. The build warns about what is larger (`SS2060`). */
export interface Budgets {
  /**
   * The script of one component.
   *
   * @default 2048
   */
  component: number;
  /**
   * The scripts that start with a page, compressed as one text.
   *
   * @default 15360
   */
  pageJs: number;
  /**
   * The HTML of a page.
   *
   * @default 153600
   */
  pageHtml: number;
  /**
   * The data that a page carries for its scripts.
   *
   * @default 20480
   */
  captures: number;
}

/** When components with `load="visible"` and `load="idle"` start. */
export interface LoadOptions {
  /**
   * How far from the window `load="visible"` starts: one to four lengths in `px` or `%`, as in CSS.
   *
   * @default "200px"
   */
  visibleMargin: string;
  /**
   * The latest time at which `load="idle"` starts, in milliseconds.
   *
   * @default 2000
   */
  idleTimeout: number;
}

interface CommonConfig {
  /**
   * The folder the build writes. It is replaced whole, so give it a folder of its own.
   *
   * @default "dist"
   */
  outDir?: string;
  /**
   * The folder inside `outDir` for scripts, CSS and imported files.
   *
   * @default "_stato"
   */
  assetsDir?: string;
  /**
   * `"split"` links on each page the CSS that it needs. `"site"` writes one file for all.
   *
   * @default "split"
   */
  css?: "split" | "site";
  /**
   * The JavaScript that browser code may use, as esbuild names it.
   *
   * @default "es2022"
   */
  target?: string;
  /**
   * `"modules"` writes script files. `"inline"` puts all script in the page, for hosts that send `.js` with a wrong type. A library takes only `"modules"`.
   *
   * @default "modules"
   */
  scripts?: "modules" | "inline";
  /** Sizes above which the build warns. One left out keeps its default. A library takes only `component`. */
  budgets?: Partial<Budgets>;
  /** How early components with `load="visible"` and `load="idle"` start. */
  load?: Partial<LoadOptions>;
  /**
   * esbuild plugins for CSS, other files and modules they write. They run after the plugin of StatoSphere.
   *
   * @default []
   */
  esbuildPlugins?: readonly Plugin[];
}

/** The options of a site. Only `site` is required. */
export interface SiteConfig extends CommonConfig {
  /** The address of the site, without a path: `"https://example.com"`. Used for `url.href`, the sitemap and redirects. */
  site: string;
  /**
   * The folder the site is served from, such as `"/docs/"`. Links in the HTML get it by themselves.
   *
   * @default "/"
   */
  base?: string;
  /**
   * The folder of the source, with `pages/` in it.
   *
   * @default "src"
   */
  srcDir?: string;
  /**
   * The folder whose files are copied to the output unchanged.
   *
   * @default "public"
   */
  publicDir?: string;
  /**
   * `"directory"` writes `about/index.html`. `"file"` writes `about.html`, for hosts that know no folders.
   *
   * @default "directory"
   */
  urls?: "directory" | "file";
  /**
   * Where the small script that starts a page is: `"inline"` in the page, or `"file"` for a policy that allows no inline script.
   *
   * @default "inline"
   */
  entry?: "inline" | "file";
  /**
   * The Content Security Policy of the pages. The default is strict: everything comes from the site itself.
   *
   * Directives given here replace or add to the default ones, `false` for a directive removes it, and `csp: false` writes no policy.
   *
   * @example
   * ```ts
   * csp: { "connect-src": "'self' https://api.example.com" }
   * ```
   */
  csp?: CspDirectives | false;
  /**
   * Old paths and where each leads, a path or an address: `{ "/movies/": "/films/" }`.
   *
   * @default {}
   */
  redirects?: Readonly<Record<string, string>>;
  /**
   * What a broken internal link does: stops the build, warns, or nothing.
   *
   * @default "error"
   */
  links?: "error" | "warn" | "off";
  /**
   * Lets browsers that can do so fetch linked pages of the site ahead of a click.
   *
   * @default false
   */
  speculation?: boolean;
  /**
   * The most workers that render pages in a build. `"auto"` allows one for each processor less one.
   *
   * @default "auto"
   */
  workers?: number | "auto";
}

/**
 * The options of a library: components that a program renders with `renderPage` or an editor shows with `mount`.
 *
 * More: `npx statosphere guide library`.
 */
export interface LibraryConfig extends CommonConfig {
  /** Builds a library instead of a site. */
  library: {
    /** The modules that the package exports, by the name of the file to write: `{ index: "src/index.ts" }`. */
    entries: Readonly<Record<string, string>>;
    /**
     * Also writes the scripts that `mount` needs, for an editor.
     *
     * @default false
     */
    mount?: boolean;
  };
}

/** The options of `stato.config.ts`, for a site or for a library. */
export type Config = SiteConfig | LibraryConfig;

export interface Library {
  entries: Readonly<Record<string, string>>;
  mount?: boolean;
  name: string;
}

export type ResolvedConfig = Required<Omit<SiteConfig, "load" | "budgets">> & { load: LoadOptions; budgets: Budgets; library?: Library };

/**
 * Types the config of a site or of a library. Make it the default export of `stato.config.ts`.
 *
 * More: `npx statosphere guide config`.
 *
 * @example
 * ```ts
 * import { defineConfig } from "statosphere";
 *
 * export default defineConfig({
 *   site: "https://example.com",
 * });
 * ```
 */
export function defineConfig(config: Config): Config {
  return config;
}
