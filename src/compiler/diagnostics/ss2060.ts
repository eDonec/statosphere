import type { DiagnosticDefinition } from "./index.ts";

export type Budget = "component" | "pageJs" | "pageHtml" | "captures";

const what: Readonly<Record<Budget, (at: string) => string>> = {
  component: (at) => `The script of the component \`${at}\``,
  pageJs: (at) => `The script the page \`${at}\` loads at once`,
  pageHtml: (at) => `The HTML of the page \`${at}\``,
  captures: (at) => `The captured data on the page \`${at}\``,
};

const fixes: Readonly<Record<Budget, string>> = {
  component: "Move what only some visitors need to a component of its own, or import less in client code.",
  pageJs: 'Give the components a visitor does not need at once a `load` such as "visible" or "interact".',
  pageHtml: "Split the page, or render fewer items on it.",
  captures: "Read fewer fields in client code, or fetch the data in the browser. `stato explain` lists what is captured.",
};

const ss2060 = {
  code: "SS2060",
  severity: "warning",
  message: (budget: Budget, at: string, bytes: number, limit: number, others: number) =>
    `${what[budget](at)} is ${bytes} bytes with gzip, over the budget \`${budget}\` of ${limit}.\n${
      others > 0 ? `So ${others === 1 ? "is 1 other page" : `are ${others} other pages`} of this file. ` : ""
    }${budget === "component" ? "Every page that uses the component downloads it for its visitors." : "Every visitor of the page downloads it."}`,
  fix: (budget: Budget, _at: string, bytes: number, _limit: number, _others: number) => `${fixes[budget]} Or accept the size with \`budgets: { ${budget}: ${bytes} }\` in the config, and the warning goes.`,
} satisfies DiagnosticDefinition<[budget: Budget, at: string, bytes: number, limit: number, others: number]>;

export default ss2060;
