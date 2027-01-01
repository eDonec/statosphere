import type { DiagnosticDefinition } from "./index.ts";

export type RowProblem = { kind: "type"; text: string; type: string } | { kind: "given"; text: string } | { kind: "jsx" } | { kind: "made"; text: string; prop: string } | { kind: "await" };

const what = (problem: RowProblem): string => {
  if (problem.kind === "type") return `\`${problem.text}\` in a row of this list has the type \`${problem.type}\`, which may be more than text`;
  if (problem.kind === "given") return `\`${problem.text}\` in a row of this list calls a function that the parent gives, and what it makes may be more than text`;
  if (problem.kind === "made") return `The function given as \`${problem.prop}\` in a row of this list reads \`${problem.text}\`, and the browser has one copy of what it makes for every row`;
  return problem.kind === "jsx" ? "This expression in a row of a list makes JSX in a form the browser cannot fill" : "A row of this list waits for a promise";
};

const ss1310 = {
  code: "SS1310",
  severity: "error",
  message: (problem: RowProblem) => `${what(problem)}.\nThe browser makes the rows of a list held in state, and it writes only text and attributes into them, at once.`,
  fix: (problem: RowProblem) => {
    if (problem.kind === "type") return "Give the field a type that is a `string` or a `number`, and write the element in the row itself.";
    if (problem.kind === "given") return "Let the parent make the rows and give them as the children: `<List>{items.map((item) => <li key={item.id}>…</li>)}</List>`, and write `<ul>{children}</ul>` here. Or put the row into a component of its own, `<Row key={item.id} item={item} draw={draw} />`, and call the function there with one object: `<li>{draw ? draw({ item }) : item.name}</li>`.";
    if (problem.kind === "made") return `Give \`${problem.text}\` to the component as an attribute, and let the component pass it to the function with the others.`;
    if (problem.kind === "jsx") return "Write the element in the row, as `{item.isNew && <b>New</b>}` or as a list of its own, `{item.parts.map((part) => <b key={part.id}>{part.text}</b>)}`, and put only text in other expressions.";
    return "Wait for the value before you assign it to state, and keep the result in the item.";
  },
} satisfies DiagnosticDefinition<[problem: RowProblem]>;

export default ss1310;
