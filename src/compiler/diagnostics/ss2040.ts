import type { DiagnosticDefinition } from "./index.ts";

export type KeyProblem = { kind: "repeated"; key: string } | { kind: "invalid"; found: string } | { kind: "item"; key: string };

const what = (problem: KeyProblem): string => {
  if (problem.kind === "repeated") return `Two rows of this list have the key ${problem.key}`;
  if (problem.kind === "invalid") return `A row of this list has the key ${problem.found}, which is not a string or a number`;
  return `The same value is in the array of this list twice, the second time with the key ${problem.key}`;
};

const ss2040 = {
  code: "SS2040",
  severity: "error",
  message: (problem: KeyProblem) => `${what(problem)}.\nThe browser finds each row through its own item, so every row needs one of its own.`,
  fix: (problem: KeyProblem) =>
    problem.kind === "item" ? "Remove the repeated value, or make each item an object of its own." : "Use a field that is unique in the list, such as an id.",
} satisfies DiagnosticDefinition<[problem: KeyProblem]>;

export default ss2040;
