import { defaultPolicy } from "./csp.ts";
import type { ResolvedConfig } from "./define.ts";

export type Defaults = Omit<ResolvedConfig, "site" | "library">;

export function defaults(): Defaults {
  return {
    base: "/",
    srcDir: "src",
    outDir: "dist",
    publicDir: "public",
    assetsDir: "_stato",
    urls: "directory",
    scripts: "modules",
    entry: "inline",
    css: "split",
    target: "es2022",
    csp: { ...defaultPolicy },
    budgets: { component: 2048, pageJs: 15360, pageHtml: 153600, captures: 20480 },
    redirects: {},
    links: "error",
    load: { visibleMargin: "200px", idleTimeout: 2000 },
    speculation: false,
    esbuildPlugins: [],
    workers: "auto",
  };
}
