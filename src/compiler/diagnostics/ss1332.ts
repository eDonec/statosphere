import type { DiagnosticDefinition } from "./index.ts";

interface Unwritten {
  tag: string;
  by?: string | undefined;
  component?: string | undefined;
  isBetween: boolean;
}

const ss1332 = {
  code: "SS1332",
  severity: "error",
  message: ({ tag, by, component, isBetween }: Unwritten) =>
    `${isBetween ? `State stands between the tags of \`<${tag}>\`, which ${by === undefined ? "does" : "is given a component that does"} not write them.` : `A component given to \`<${tag}>\` does not write its children, and \`<Slot>\` in \`${by}\` has state between its tags.`}\n${component === undefined ? "The function" : `\`${component}\``} writes no \`children\`, so what stands there would be lost.`,
  fix: ({ component }: Unwritten) =>
    `Let ${component === undefined ? "the function" : `\`${component}\``} write its \`children\`: \`({ children, ...rest }) => <span {...rest}>{children}</span>\`.`,
} satisfies DiagnosticDefinition<[use: Unwritten]>;

export default ss1332;
