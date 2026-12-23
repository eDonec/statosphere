export interface Hostile {
  name: string;
  text: string;
}

export const hostile: readonly Hostile[] = [
  { name: "tag", text: "<b>bold</b><script>alert(1)</script>" },
  { name: "quotes", text: `"double" 'single' \`tick\`` },
  { name: "reference", text: "&amp; &lt; &copy; &#39; &" },
  { name: "closers", text: "</textarea></option></pre></title></style></script><!-- --> ]]>" },
  { name: "newline-first", text: "\nsecond line" },
  { name: "two-newlines-first", text: "\n\nthird line" },
  { name: "inner-newlines", text: "one\ntwo\n" },
  { name: "carriage-return", text: "one\r\ntwo\rthree" },
  { name: "spaces", text: "  two  spaces\tand a tab  " },
  { name: "separators", text: "\u2028line\u2029paragraph\u00a0space\ufeff" },
  { name: "astral", text: "\u{1f1eb}\u{1f1f7} e\u0301 \u{20000}" },
  { name: "template", text: "${value} {value} {{value}} $& $1 $$" },
  { name: "empty", text: "" },
  { name: "zero", text: "0" },
  { name: "false", text: "false" },
];
