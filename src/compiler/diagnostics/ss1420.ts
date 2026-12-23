import type { DiagnosticDefinition } from "./index.ts";

const ss1420 = {
  code: "SS1420",
  severity: "error",
  message: (store: string) =>
    `The store \`${store}\` is persisted without a \`key\`.\nA key made from the file's path would lose every visitor's data when the file moves.`,
  fix: (store: string) =>
    `Name the storage key, such as \`{ persist: "local", key: "${store}" }\`.`,
} satisfies DiagnosticDefinition<[store: string]>;

export default ss1420;
