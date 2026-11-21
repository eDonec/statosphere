import type { DiagnosticDefinition } from "./index.ts";

const why: Readonly<Record<string, string>> = {
  "</style": "The browser ends `<style>` at the first `</style`, so the rest of the text would be read as HTML.",
  "</script": "The browser ends `<script>` at the first `</script`, so the rest of the text would be read as HTML.",
  "<!--": "Inside `<script>`, `<!--` changes how the browser finds the closing tag, so the rest of the page could be read as script.",
};

const ss2006 = {
  code: "SS2006",
  severity: "error",
  message: (file: string, tag: string, found: string) =>
    `The text inside \`<${tag}>\` in \`${file}\` contains \`${found}\`.\n${why[found] ?? ""}`,
  fix: (_file: string, tag: string) =>
    tag === "style"
      ? "Move the CSS into a `.css` file and import it, or remove `</style` from the text."
      : 'Escape `<` inside the script\'s strings, as in `JSON.stringify(data).replaceAll("<", "\\\\u003c")`.',
} satisfies DiagnosticDefinition<[file: string, tag: string, found: string]>;

export default ss2006;
