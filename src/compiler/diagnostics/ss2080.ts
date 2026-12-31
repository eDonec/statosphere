import type { DiagnosticDefinition } from "./index.ts";

const ss2080 = {
  code: "SS2080",
  severity: "error",
  message: (what: string, reason: string, _isRow: boolean) => `${what} could not be rendered: ${reason}.`,
  fix: (_what: string, _reason: string, isRow: boolean) =>
    isRow
      ? "The build renders one such row for each list, which the browser copies for a new item, so what a component or a context in it reads must allow `null`, as in `items ?? []` or `user?.name`."
      : "A side is rendered by the build whether or not it is shown, so everything it reads must have a value while it is hidden too, as in `user?.name`.",
} satisfies DiagnosticDefinition<[what: string, reason: string, isRow: boolean]>;

export default ss2080;
