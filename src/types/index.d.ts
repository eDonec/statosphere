/// <reference path="./runes.d.ts" />
/// <reference path="./jsx.d.ts" />
/// <reference path="./imports.d.ts" />

export * from "../../dist/index.js";

/**
 * Writes the element in `of`, with the attributes, state, handlers and children of your component added to it.
 *
 * `of` takes an element, a component or a function that makes one. Classes and styles are joined and both handlers run, the element's first. Any other attribute of the element wins.
 *
 * More: `npx statosphere guide slot`.
 *
 * @example
 * ```tsx
 * <Slot of={render ?? <button type="button" />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>
 *   {children}
 * </Slot>
 * ```
 */
export declare function Slot(props: {
  /** The element, or a component or function that makes it. */
  of: unknown;
  // biome-ignore lint/suspicious/noExplicitAny: which element it writes is known only where it is given
} & JSX.OpenAttributes & JSX.Handlers<any>): JSX.Element;
