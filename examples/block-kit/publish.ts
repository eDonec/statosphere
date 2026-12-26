import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Content, Page } from "statosphere-example-block-kit";
import library from "statosphere-example-block-kit/stato-library.json" with { type: "json" };
import { renderPage } from "statosphere/library";

const from = import.meta.dirname;
const to = join(from, "published");
const assets = "/_blocks/";

await rm(to, { recursive: true, force: true });
const files = new Set<string>();
for (const name of (await readdir(join(from, "content"))).sort()) {
  const content = JSON.parse(await readFile(join(from, "content", name), "utf8")) as Content;
  const page = await renderPage(library, Page, { content }, { assets, csp: {} });
  for (const { message } of page.warnings) console.warn(message);
  for (const file of page.files) files.add(file);
  const path = name === "index.json" ? "index.html" : join(name.replace(/\.json$/, ""), "index.html");
  await mkdir(dirname(join(to, path)), { recursive: true });
  await writeFile(join(to, path), page.html);
}
for (const file of files) {
  await mkdir(dirname(join(to, assets, file)), { recursive: true });
  await copyFile(join(from, "dist", library.assetsDir, file), join(to, assets, file));
}
