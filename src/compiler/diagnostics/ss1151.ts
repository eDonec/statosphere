import type { DiagnosticDefinition } from "./index.ts";

export type LifecycleProblem = "list" | "name" | "other";

const ss1151 = {
  code: "SS1151",
  severity: "error",
  message: (rune: string, problem: LifecycleProblem, _fix: string) =>
    problem === "list"
      ? `\`${rune}\` takes one function and no list of dependencies.\n${rune === "$effect" ? "The compiler finds the state the function reads, and runs it again when that state changes." : "The function runs once, when the component starts, so nothing makes it run again."}`
      : `\`${rune}\` takes one function, written in place${problem === "name" ? "" : ", and nothing else"}.\nThe compiler reads the function to find ${rune === "$effect" ? "the state it depends on" : "what it needs from the build"}${problem === "name" ? ", which a name hides" : ""}.`,
  fix: (_rune: string, _problem: LifecycleProblem, fix: string) => fix,
} satisfies DiagnosticDefinition<[rune: string, problem: LifecycleProblem, fix: string]>;

export default ss1151;
