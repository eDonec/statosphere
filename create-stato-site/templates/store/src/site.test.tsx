import assert from "node:assert/strict";
import { test } from "node:test";
import { notes } from "./notes";
import { assertComplete, builtPages, readPage } from "./test/built-site";

const live: Record<string, boolean> = {
  "404.html": true,
  "about/index.html": true,
  "index.html": true,
  "notes/index.html": true,
  "saved/index.html": true,
  ...Object.fromEntries(notes.map(({ slug }) => [`notes/${slug}/index.html`, true])),
};

test("the build writes every page", () => {
  assert.deepEqual(builtPages(), Object.keys(live).sort());
});

for (const [path, hasScript] of Object.entries(live)) {
  test(`${path} is complete and ships ${hasScript ? "its components" : "no script"}`, () => {
    const html = readPage(path);
    assertComplete(html);
    assert.equal(/<script/.test(html), hasScript);
  });
}

for (const note of notes) {
  test(`the note ${note.slug} has its text and a link in the list`, () => {
    const html = readPage(`notes/${note.slug}/index.html`);
    assert.ok(html.includes(`<title>${note.title} | `));
    for (const paragraph of note.text) assert.ok(html.includes(paragraph));
    assert.ok(readPage("notes/index.html").includes(`href="/notes/${note.slug}/"`));
  });
}

test("the home page shows each live component and the latest notes", () => {
  const html = readPage("index.html");
  assert.match(html, /<output[^>]*>3<\/output>/);
  assert.match(html, />68</);
  for (const note of notes.slice(0, 2)) assert.ok(html.includes(`href="/notes/${note.slug}/"`));
});

test("the header of every page leads to the notes and the about page", () => {
  for (const path of builtPages()) assert.match(readPage(path), /<nav[^]*href="\/notes\/"[^]*href="\/about\/"[^]*<\/nav>/);
});

test("every note can be saved, and the page of saved notes knows each one", () => {
  for (const note of notes) {
    assert.match(readPage(`notes/${note.slug}/index.html`), /<button[^>]*>Save this note<\/button>/);
    assert.ok(readPage("saved/index.html").includes(note.title));
  }
});
