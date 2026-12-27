import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { Page } from "my-blocks";
import library from "my-blocks/stato-library.json" with { type: "json" };
import { renderPage } from "statosphere/library";

const props = {
  title: "Hello",
  content: [
    { type: "Text", props: { text: "Written by a program." } },
    { type: "Counter", props: { start: 3 } },
  ],
};

const { html, files } = await renderPage(library, Page, props, { assets: "/blocks/" });

await mkdir("out/blocks", { recursive: true });
await writeFile("out/index.html", html);
for (const file of files) await copyFile(`dist/_stato/${file}`, `out/blocks/${file}`);
