import type { DiagnosticDefinition } from "./index.ts";

const ss2010 = {
  code: "SS2010",
  severity: "error",
  message: (page: string, attribute: string, href: string, others: number) =>
    `The page \`${page}\` links to \`${href}\` in its \`${attribute}\` attribute, and the build writes nothing at that path.\nNo page, built file, public file or redirect has that path, so a visitor who follows the link would get a 404.${
      others > 0 ? `\nThe same link is on ${others} other ${others === 1 ? "page" : "pages"}.` : ""
    }`,
  fix: (_page: string, attribute: string, href: string, _others: number) =>
    `Point \`${attribute}\` at an existing page, a file under \`public/\` or an imported asset, or add the page that \`${href}\` names.`,
} satisfies DiagnosticDefinition<[page: string, attribute: string, href: string, others: number]>;

export default ss2010;
