import type { DiagnosticDefinition } from "./index.ts";

const ss1031 = {
  code: "SS1031",
  severity: "error",
  message: () =>
    "`raw()` is called from client code.\n`raw()` marks build-time HTML as trusted; the browser never sets HTML from a string.",
  fix: () => "Call `raw()` in the component body and render the result in the JSX.",
} satisfies DiagnosticDefinition<[]>;

export default ss1031;
