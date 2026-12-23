import type { DiagnosticDefinition } from "./index.ts";

const ss1312 = {
  code: "SS1312",
  severity: "error",
  message: () =>
    "A row of this list holds a list of its own.\nThe browser makes the rows from one template, which has a fixed number of elements, so it cannot make an inner list for each row.",
  fix: () => "Flatten the data into one list before you assign it to state, or write the inner values as text: {item.tags.join(\", \")}",
} satisfies DiagnosticDefinition<[]>;

export default ss1312;
