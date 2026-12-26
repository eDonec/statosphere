import type { DiagnosticDefinition } from "./index.ts";

export type MissingPart = "layout" | "html" | "head" | "body";

const why =
  "The build writes the doctype and puts stylesheet links and `<Head>` content into the `<head>` the root layout writes, so the root layout must write the whole document itself.";

const whyDocument = "`renderPage` writes the doctype and puts stylesheet links and `<Head>` content into the `<head>` of the page, so the component must write the whole document.";

const missingIn = (component: string, missing: MissingPart): string => {
  if (missing === "head") return `The component \`${component}\` writes no \`<head>\`.`;
  if (missing === "body") return `The component \`${component}\` writes no \`<body>\` after its \`<head>\`.`;
  return `The component \`${component}\` does not write \`<html>\` as the outermost element of the page.`;
};

const ss2004 = {
  code: "SS2004",
  severity: "error",
  message: (file: string, missing: MissingPart, _layout: string, component?: string) => {
    if (component !== undefined) return `${missingIn(component, missing)}\n${whyDocument}`;
    const first =
      missing === "layout"
        ? `The page \`${file}\` has no root layout, so nothing writes its \`<html>\`, \`<head>\` and \`<body>\`.`
        : missing === "html"
          ? `The root layout \`${file}\` does not write \`<html>\` as the outermost element of the page.`
          : missing === "head"
            ? `The root layout \`${file}\` does not write a \`<head>\` element itself.`
            : `The root layout \`${file}\` does not write a \`<body>\` after its \`<head>\`.`;
    const extra = missing === "head" ? "\nA `<head>` rendered by a component the layout calls does not count." : "";
    return `${first}\n${why}${extra}`;
  },
  fix: (_file: string, missing: MissingPart, layout: string, component?: string) =>
    `${component !== undefined ? `Write \`${component}\` so that it returns` : `${missing === "layout" ? "Add" : "Write"} \`${layout}\` so that its default export returns`}:\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n  </head>\n  <body>{children}</body>\n</html>`,
} satisfies DiagnosticDefinition<[file: string, missing: MissingPart, layout: string, component?: string]>;

export default ss2004;
