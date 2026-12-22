import type { DiagnosticDefinition } from "./index.ts";

const ss3030 = {
  code: "SS3030",
  severity: "warning",
  message: (rows: number) =>
    `This list writes ${rows} rows into the page, over the limit of 2000.\nEvery row is in the HTML, and each update looks at every row.`,
  fix: (_rows: number) => "Move the data behind an API and render the rows that are shown in a client list.",
} satisfies DiagnosticDefinition<[rows: number]>;

export default ss3030;
