import type { DiagnosticDefinition } from "./index.ts";

const ss3010 = {
  code: "SS3010",
  severity: "warning",
  message: (page: string, tag: string) =>
    `The page \`${page}\` has a \`style\` attribute on \`<${tag}>\`, and the policy of this site blocks it.\nA browser ignores the attribute, so the element loses that style.`,
  fix: (_page: string, _tag: string) => "Move the style to a stylesheet and a class, or allow it with `\"style-src-attr\": \"'unsafe-inline'\"` in `csp`.",
} satisfies DiagnosticDefinition<[page: string, tag: string]>;

export default ss3010;
