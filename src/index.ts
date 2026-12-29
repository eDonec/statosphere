import type { Html } from "./render/html.ts";

export { defineConfig } from "./config/define.ts";
export type { VisitAnswer, VisitOptions, Visitor, VisitPage, VisitTarget } from "./cli/visitor.ts";
export type { Config, LibraryConfig, SiteConfig } from "./config/define.ts";
export { Head } from "./render/head.ts";
export { raw } from "./render/raw.ts";
export { Slot } from "./render/slot.ts";

export type Children = Html | string | number | boolean | null | undefined | Promise<Children> | readonly Children[];

type PathsEntry<F> = F extends () => infer R ? (Awaited<R> extends readonly (infer E)[] ? E : never) : never;

export interface PageProps<F = undefined> {
  params: F extends undefined
    ? Record<string, string>
    : PathsEntry<F> extends { params: infer P }
      ? P
      : Record<string, string>;
  props: F extends undefined ? undefined : PathsEntry<F> extends { props: infer P } ? P : undefined;
  url: URL;
}

export interface LayoutProps {
  children: Children;
  params: Record<string, string>;
  url: URL;
}
