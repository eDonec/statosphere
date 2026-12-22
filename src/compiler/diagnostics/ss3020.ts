import type { DiagnosticDefinition } from "./index.ts";

const ss3020 = {
  code: "SS3020",
  severity: "warning",
  message: (bytes: number) =>
    `One instance of this component writes ${bytes} bytes of captured data into the page, over the limit of 10240.\nEvery visitor downloads it with the HTML, whether or not they use the component.`,
  fix: (_bytes: number) => "Read fewer fields in client code, or fetch the data in the browser. `stato explain` lists what is captured.",
} satisfies DiagnosticDefinition<[bytes: number]>;

export default ss3020;
