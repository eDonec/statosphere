import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { build } from "esbuild";
import { docsLink } from "../src/compiler/diagnostics/print.ts";
import { definitions } from "../src/compiler/diagnostics/index.ts";
import { dateOf, draftsOf, guideFiles, linksOf, missingFrom, notesOf, reportOf, unpublished, versionOf } from "../scripts/release-check.ts";
import { repoRoot } from "./helpers/site.ts";

const read = (path: string): string => readFileSync(join(repoRoot, path), "utf8").replaceAll("\r\n", "\n");
const manifest = JSON.parse(read("package.json")) as { version: string; repository: { url: string }; homepage: string };

describe("the release check", () => {
  test("a tag names the version of package.json, and any other tag is refused", () => {
    assert.equal(versionOf("v1.2.3", "1.2.3"), "1.2.3");
    for (const tag of ["1.2.3", "v1.2.4", "v1.2.3-rc.1", ""]) assert.throws(() => versionOf(tag, "1.2.3"), /package\.json has 1\.2\.3/);
  });

  test("the notes of a version are its section of the changelog, without the ones around it", () => {
    const changelog = "# Changelog\n\n## 0.2.0 (2027-02-01)\n\nSecond.\n\n### Fixed\n\n- One.\n\n## 0.1.0 (2027-01-01)\n\nFirst.\n";
    assert.equal(notesOf(changelog, "0.2.0"), "Second.\n\n### Fixed\n\n- One.");
    assert.equal(notesOf(changelog, "0.1.0"), "First.");
    assert.throws(() => notesOf(changelog, "0.3.0"), /no section for 0\.3\.0/);
    assert.throws(() => notesOf("## 0.1.0\n\n## 0.0.1\n\nText.\n", "0.1.0"), /no section for 0\.1\.0/);
  });

  test("a version is released only when its section has a date", () => {
    const changelog = "## 0.2.0 (unreleased)\n\nSecond.\n\n## 0.1.0 (2027-01-01)\n\nFirst.\n";
    assert.equal(dateOf(changelog, "0.1.0"), "2027-01-01");
    for (const version of ["0.2.0", "0.3.0", "0.1"]) assert.throws(() => dateOf(changelog, version), /no date/);
  });

  test("a page counts only when it answers 200 and names its code", async () => {
    const server = createServer((request, response) => {
      response.statusCode = request.url === "/gone" ? 404 : 200;
      response.end(request.url === "/ss1001" ? "<h1>SS1001: a title</h1>" : "<h1>Home</h1>");
    }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const links = new Map([["SS1001", `${base}/ss1001`], ["SS1002", `${base}/gone`], ["SS1003", `${base}/ss1003`]]);
      assert.deepEqual([...(await unpublished(links))], [[`${base}/gone`, `SS1002  ${base}/gone  404`], [`${base}/ss1003`, `SS1003  ${base}/ss1003  does not name SS1003`]]);
    } finally {
      server.close();
    }
  });
});

describe("the pages that wait for their publication", () => {
  const page = "https://statosphere.dev/diagnostics/ss2070";
  const file = "https://www.statosphere.dev/docs/tutorial examples/guides/tutorial/site/a.ts";
  const gaps = new Map([[page, `SS2070  ${page}  404`], [file, "the tutorial does not show a.ts"]]);

  test("a gap on the list is a warning, and the output is the notes and nothing more", () => {
    const { out, warnings } = reportOf("1.2.3", "Notes.", gaps, [page, file]);
    assert.equal(out, "Notes.\n");
    assert.equal(warnings.length, 1);
    for (const gap of gaps.values()) assert.ok(warnings[0]?.includes(gap));
    assert.deepEqual(reportOf("1.2.3", "Notes.", new Map(), []), { out: "Notes.\n", warnings: [] });
  });

  test("a gap that is not on the list stops the release and is the only one named", () => {
    const refused = (drafts: string[], named: RegExp, silent: RegExp): void =>
      assert.throws(() => reportOf("1.2.3", "Notes.", gaps, drafts), ({ message }: Error) => /^The site is not ready for 1\.2\.3:/.test(message) && named.test(message) && !silent.test(message));
    refused([file], /SS2070/, /a\.ts/);
    refused([page], /a\.ts/, /SS2070/);
    refused([page, "https://www.statosphere.dev/docs/tutorial"], /a\.ts/, /SS2070/);
  });

  test("an entry that is published by now is named, and does not stop the release", () => {
    const { out, warnings } = reportOf("1.2.3", "Notes.", new Map(), [page]);
    assert.equal(out, "Notes.\n");
    assert.deepEqual(warnings, [`Take it off the list in docs/drafts.md, it is published or not checked: ${page}`]);
  });

  test("the list has one address in each entry, and no other text counts", () => {
    assert.deepEqual(draftsOf(`# Drafts\n\nSee https://example.com/a.\n\n- ${page}\n- ${file}\n- a word\n`), [page, file]);
    for (const link of draftsOf(read("docs/drafts.md"))) assert.match(link, /^https:\/\/(www\.)?statosphere\.dev\/\S+( examples\/guides\/\S+)?$/);
  });
});

describe("the published guides", () => {
  test("a guide is stale when a block of code differs from the file the tests build", () => {
    const page = "# Tutorial\n\n```ts\nconst a = 1;\n\nexport { a };\n```\n\nThen:\n\n```text\ndist/index.html\n```\n";
    const files = { "a.ts": "const a = 1;\n\nexport { a };\n", "b.ts": "const a = 1;\n", "files.txt": "dist/index.html\n" };
    assert.deepEqual(missingFrom(page, files), ["b.ts"]);
  });

  test("each guide with code has its files, by path", () => {
    const guides = guideFiles();
    assert.deepEqual([...guides.keys()].sort(), ["getting-started", "libraries", "testing", "tutorial"]);
    assert.ok("site/src/pages/index.tsx" in (guides.get("tutorial") ?? {}));
    assert.ok("report.txt" in (guides.get("tutorial") ?? {}));
  });

  test("the readme shows the tested code of getting started and links to the docs", () => {
    const { "site/src/components/counter.tsx": counter = "", "site/src/pages/index.tsx": page = "" } = guideFiles().get("getting-started") ?? {};
    assert.deepEqual(missingFrom(read("README.md"), { counter, page }), []);
    assert.ok([...linksOf(read("README.md"), manifest.homepage).values()].includes(`${manifest.homepage}/docs`));
  });
});

test("the changelog has notes for the version of package.json", () => {
  assert.notEqual(notesOf(read("CHANGELOG.md"), manifest.version), "");
});

test("the package names the repository its provenance is checked against", () => {
  assert.equal(manifest.repository.url, "git+https://github.com/eDonec/statosphere.git");
});

test("every diagnostic links to a page of its own on the site of the package", () => {
  const site = new URL(manifest.homepage).hostname.replace(/^www\./, "");
  const links = [...definitions.keys()].map((code) => new URL(docsLink(code)));
  assert.ok(links.every(({ hostname }) => hostname === site));
});

for (const script of ["smoke", "release-check"]) {
  test(`${script} reaches only Node and files of the repository, because its job installs nothing`, async () => {
    const { metafile } = await build({ absWorkingDir: repoRoot, entryPoints: [`scripts/${script}.ts`], bundle: true, packages: "external", platform: "node", format: "esm", tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } }, metafile: true, write: false, logLevel: "error" });
    const packages = Object.entries(metafile.inputs).flatMap(([file, { imports }]) => imports.filter(({ path, external }) => external === true && !path.startsWith("node:")).map(({ path }) => `${file} imports ${path}`));
    assert.ok(Object.keys(metafile.inputs).length > 1);
    assert.deepEqual(packages, []);
  });
}

describe("the image of the browser tests", () => {
  test("has the version of Playwright that is installed, which finds its browsers in no other", () => {
    const lock = JSON.parse(readFileSync(join(repoRoot, "package-lock.json"), "utf8")) as { packages: Record<string, { version: string }> };
    const images = [...readFileSync(join(repoRoot, ".github", "workflows", "ci.yml"), "utf8").matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((match) => match[1]);
    assert.ok(images.length > 0);
    assert.deepEqual(new Set(images), new Set([lock.packages["node_modules/@playwright/test"]?.version]));
  });
});
