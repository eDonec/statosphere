import type { DiagnosticDefinition } from "./index.ts";

interface Untaken {
  prop: string;
  tag: string;
  given?: string | undefined;
  by?: string | undefined;
  component?: string | undefined;
  as?: string | undefined;
  isHandler: boolean;
}

const nameOf = ({ component, as }: Untaken): string => (component !== undefined ? `\`${component}\`` : as === undefined ? "the function" : `the component that is given as \`${as}\``);
const first = (text: string): string => text.replace(/^t/, "T");

const ss1331 = {
  code: "SS1331",
  severity: "error",
  message: (use: Untaken) => {
    const { prop, tag, given, by, component, isHandler } = use;
    const what = given === undefined ? `\`${prop}\` on \`<${tag}>\` is given to a component that does not take it.` : `${component === undefined ? "The function" : `\`<${component}>\``} in \`${given}\` of \`<${tag}>\` does not take \`${prop}\`, which \`<Slot>\` in \`${by}\` adds.`;
    const why = isHandler ? "The handler is put on the element by the component that writes it." : "It follows state, and the component that writes the element has to put it there.";
    return `${what}\n${why} ${first(nameOf(use))} neither names \`${prop}\` nor takes the rest of its props, so it would be lost.`;
  },
  fix: (use: Untaken) => `Let ${nameOf(use)} take the rest of its props and put them on its element: \`({ children, ...rest }) => <button type="button" {...rest}>{children}</button>\`.`,
} satisfies DiagnosticDefinition<[use: Untaken]>;

export default ss1331;
