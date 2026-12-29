import type { DiagnosticDefinition } from "./index.ts";

type Open = readonly [prop: string, place: string | undefined];

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, component?: string, open?: Open) =>
    open !== undefined
      ? `The prop \`${open[0]}\` of a use of \`<${component}>\` holds ${found}${path === "" ? "" : ` at \`${path}\``}, which is not JSON.\n${open[1] === undefined ? `The script of \`${component}\` reads \`${open[0]}\`, so it takes` : `This use passes no state, but another does: ${open[1]} makes \`${open[0]}\` follow state on every page. The script of \`${component}\` then reads`} the first value of each use from the page, which holds it as JSON.`
      : `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (_found: string, _path: string, component?: string, open?: Open) =>
    open !== undefined ? `Pass \`<${component}>\` a value that JSON can hold in this use, such as \`date.toISOString()\`.` : "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string, component?: string, open?: Open]>;

export default ss2020;
