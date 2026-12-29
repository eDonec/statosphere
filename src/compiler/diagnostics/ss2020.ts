import type { DiagnosticDefinition } from "./index.ts";

type Open = readonly [prop: string, place: string | undefined];

interface Moves {
  component: string;
  context: string;
  field: string;
  place: string;
}

interface Changed {
  text: string;
  tag: string;
  prop: string;
}

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed) =>
    changed !== undefined
      ? `The function \`${changed.text}\`, given to \`<${changed.tag}>\` as \`${changed.prop}\`, is not the one that the object is declared with.\nIt was set again while the modules of the build loaded. The browser calls \`${changed.prop}\` too, and has the function of the declaration.`
      : moves !== undefined
      ? `The field \`${moves.field}\` of \`${moves.context}\` holds a function in this use of \`<${moves.component}>\`, which is not JSON.\nNothing around this use follows state, but another provider does, on this page or another: ${moves.place}. The script of \`${moves.component}\` then takes the first value of each use from the page, which holds it as JSON.`
      : open !== undefined
        ? `The prop \`${open[0]}\` of a use of \`<${component}>\` holds ${found}${path === "" ? "" : ` at \`${path}\``}, which is not JSON.\n${open[1] === undefined ? `The script of \`${component}\` reads \`${open[0]}\`, so it takes` : `This use passes no state, but another does: ${open[1]} makes \`${open[0]}\` follow state on every page. The script of \`${component}\` then reads`} the first value of each use from the page, which holds it as JSON.`
        : `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (_found: string, _path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed) =>
    changed !== undefined
      ? `Declare the object with the function that \`${changed.text}\` is to be, and leave out the code that sets it.`
      : moves !== undefined
      ? `Give \`${moves.context}\` a field with the result of \`${moves.field}\` in place of the function, or let a component with state provide it here too.`
      : open !== undefined
        ? `Pass \`<${component}>\` a value that JSON can hold in this use, such as \`date.toISOString()\`.`
        : "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed]>;

export default ss2020;
