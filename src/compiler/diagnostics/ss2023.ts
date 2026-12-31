import type { DiagnosticDefinition } from "./index.ts";
import { byName } from "./words.ts";

interface Value {
  name: string;
  inProgram?: boolean;
  part?: string | undefined;
}

const ss2023 = {
  code: "SS2023",
  severity: "error",
  message: ({ name, inProgram }: Value) =>
    inProgram === true
      ? `Client code reads \`${name}\`, which this program changed after its module had loaded.\nThe browser has the value as it is declared, whatever the page shows.`
      : `Client code reads \`${name}\`, which changed in the build as a page was rendered.\nThe browser does not render the page and has the value as it is declared.`,
  fix: ({ part }: Value) => `Give the component what the build worked out as a prop or as the first value of a state, \`$state(…)\`. Or let client code work it out.${byName(part)}`,
} satisfies DiagnosticDefinition<[value: Value]>;

export default ss2023;
