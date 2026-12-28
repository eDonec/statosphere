import assert from "node:assert/strict";
import { test } from "node:test";
import { notesFor } from "../scripts/notes.ts";

const notes = `# Code notes

Intro names \`flush.ts\`.

## Analyse

- \`src/compiler/analyse/flush.ts\` gives a bit to each variable.
- \`planFlush\` merges masks.
  A second sentence.
- \`other\` does something else.

### Events

- \`index.ts\` of the build is another file.

## Build

- The masks of \`analyse/flush.ts\` stay in order.
`;

test("the notes of a file are the bullets that name it or a name it declares", () => {
  const source = "export function planFlush() {}\nconst id = 1;\n";
  assert.equal(
    notesFor(notes, "src/compiler/analyse/flush.ts", source),
    `## Analyse

- \`src/compiler/analyse/flush.ts\` gives a bit to each variable.
- \`planFlush\` merges masks.
  A second sentence.

## Build

- The masks of \`analyse/flush.ts\` stay in order.
`,
  );
});

test("an index file is found by its folder", () => {
  assert.equal(notesFor(notes, "src/build/index.ts", ""), "");
});
