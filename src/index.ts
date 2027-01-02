import type { Html } from "./render/html.ts";

export { defineConfig } from "./config/define.ts";
export type { VisitAnswer, VisitOptions, Visitor, VisitPage, VisitTarget } from "./cli/visitor.ts";
export type { Config, LibraryConfig, SiteConfig } from "./config/define.ts";
export { Head } from "./render/head.ts";
export { raw } from "./render/raw.ts";
export { Slot } from "./render/slot.ts";

/**
 * All that JSX can show: elements, text, numbers, `null`, `false`, a promise, and arrays of these. Use it for `children` and for any prop that a page fills.
 *
 * More: `npx statosphere guide types`.
 */
export type Children = Html | string | number | boolean | null | undefined | Promise<Children> | readonly Children[];

type PathsEntry<F> = F extends () => infer R ? (Awaited<R> extends readonly (infer E)[] ? E : never) : never;

/**
 * The props of a page. For a page with `paths`, give their type: `PageProps<typeof paths>`.
 *
 * More: `npx statosphere guide pages`.
 *
 * @example
 * ```tsx
 * export const paths = () => films.map((film) => ({ params: { slug: film.slug }, props: { film } }));
 *
 * export default function FilmPage({ props, url }: PageProps<typeof paths>) {
 *   return <h1>{props.film.title}</h1>;
 * }
 * ```
 */
export interface PageProps<F = undefined> {
  /** The parts of the address that stand in brackets in the file name: `slug` for `[slug].tsx`. */
  params: F extends undefined
    ? Record<string, string>
    : PathsEntry<F> extends { params: infer P }
      ? P
      : Record<string, string>;
  /** The `props` of this page's entry in `paths`. */
  props: F extends undefined ? undefined : PathsEntry<F> extends { props: infer P } ? P : undefined;
  /** The whole address of the page, on the `site` of the config. */
  url: URL;
}

/**
 * The props of a `_layout.tsx`.
 *
 * More: `npx statosphere guide pages`.
 */
export interface LayoutProps {
  /** The page, or the layout nested in this one. */
  children: Children;
  /** The `params` of the page. */
  params: Record<string, string>;
  /** The whole address of the page, on the `site` of the config. */
  url: URL;
}
