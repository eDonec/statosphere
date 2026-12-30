/// <reference path="./runes.d.ts" />
/// <reference path="./jsx.d.ts" />
/// <reference path="./imports.d.ts" />

export * from "../../dist/index.js";

// biome-ignore lint/suspicious/noExplicitAny: which element it writes is known only where it is given
export declare function Slot(props: { of: unknown } & JSX.OpenAttributes & JSX.Handlers<any>): JSX.Element;
