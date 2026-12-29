import type { DiagnosticDefinition } from "./index.ts";

export type TagProblem =
  | { kind: "type"; type: string }
  | { kind: "names"; first: string; second: string; subject: string; slot?: true };

const ss1013 = {
  code: "SS1013",
  severity: "error",
  message: (tag: string, problem: TagProblem) =>
    problem.kind === "type"
      ? `The type of the tag \`<${tag}>\` is \`${problem.type}\`, which is neither a list of element names nor a component.\nThe compiler writes an element and calls a component, so it must know which one the tag is, and every name it can hold.`
      : `\`<${tag}>\` can be \`<${problem.first}>\` or \`<${problem.second}>\`, and the two follow different rules for ${problem.subject}.\nThe name is known only when the page renders, so the compiled code has to be right for every name in the type.`,
  fix: (tag: string, problem: TagProblem) =>
    problem.kind === "type"
      ? `Give \`${tag}\` a type that lists the element names it can hold, such as \`"h1" | "h2"\`, or the type of one component.`
      : problem.slot === true
        ? `Give \`<${tag}>\` elements of one kind, and write a second component for the other: one with \`<Slot of={render ?? <${problem.first} />} …>\` and one with \`<Slot of={render ?? <${problem.second} />} …>\`.`
        : `Leave \`"${problem.first}"\` or \`"${problem.second}"\` out of the type of \`${tag}\`, or write \`<${problem.first}>\` and \`<${problem.second}>\` as two elements and choose between them.`,
} satisfies DiagnosticDefinition<[tag: string, problem: TagProblem]>;

export default ss1013;
