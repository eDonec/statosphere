import { deepEqual, equal, match } from "node:assert/strict";
import { after, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { both, either, texts } from "./helpers/text-union.ts";

const one = (type: string, text = "{v}"): string => `export default function Page({ first }: { first: ${type} }) {
  let v = $state<${type}>(first);
  return <main><button type="button" onClick={() => (v = first)}>x</button><p>${text}</p></main>;
}
`;
const refused = ["string | null", "number | undefined", "string | number | null", "string | boolean", "boolean"];
const taken = ["string", "string | number", '1 | "a"', '"a" | 2 | string'];
const files: Record<string, string> = {
   "texts.tsx": texts, "either.tsx": either, "both.tsx": both, "number.tsx": one("number"), "attribute.tsx": one("string | number", "x").replace("<p>", "<p title={v}>"),
  ...Object.fromEntries(refused.map((type, at) => [`refused${at}.tsx`, one(type)])),
  ...Object.fromEntries(taken.map((type, at) => [`taken${at}.tsx`, one(type)])),
};
const emitter = openEmitter("text-union", files);
after(() => emitter.close());

test("a text that is a string or a number builds, given, sent, called, in a row and in a side", () => {
  for (const file of ["texts.tsx", "either.tsx", "both.tsx"]) deepEqual(emitter.emit(file).diagnostics, [], file);
});

test("a text of a union is written by the statement of a string, and that of a number alone stays shorter", () => {
  const code = (file: string): string => /[^\n]*textContent = v;/.exec(emitter.emit(file).client?.code ?? "")?.[0] ?? "none";
  const [plain = "none", ...unions] = taken.map((_, at) => code(`taken${at}.tsx`));
  for (const union of unions) equal(union ?? "", plain);
  match(plain, /\$e1\.querySelector\("br"\)/);
  match(code("number.tsx") ?? "", /childNodes\[1\] \? \$e1 : \$e1\.lastChild \|\| \$e1\)/);
  match(emitter.emit("attribute.tsx").client?.code ?? "", /removeAttribute\("title"\)/);
});

test("a text that may be nothing or a boolean is refused as before", () => {
  refused.forEach((type, at) => {
    const { diagnostics } = emitter.emit(`refused${at}.tsx`);
    deepEqual(diagnostics.map(({ code }) => code), ["SS1900"], type);
    match(diagnostics[0]?.message ?? "", /whose type is not `string` or `number`/, type);
  });
});
