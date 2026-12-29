# Releasing

For the people who publish `statosphere` and `create-stato-site`, which have one version. A version is released from a tag, by `.github/workflows/release.yml`. Nobody publishes from their own machine.

## Release a version

1. In a pull request, set `version` in `package.json` with `npm version <version> --no-git-tag-version`, set the same version in `create-stato-site/package.json` and in the range of `statosphere` in `create-stato-site/src/site.ts`, and write its section in `CHANGELOG.md`, with the date. [Versions](https://www.statosphere.dev/docs/versions) says which number to raise.
2. When the version adds a diagnostic or changes what a guide shows, write the page on www.statosphere.dev, and publish it or list it in [drafts.md](drafts.md). A release does not wait for a page on that list. Until it is published, the link in the message of a new diagnostic leads to no page.
3. Run `node scripts/release-check.ts`. It prints the notes of the release, or says what is missing. What is on the list of drafts is a warning, on stderr, and so is an entry of that list that is live by now: take it off.
4. Merge the pull request, then tag the merge commit:

   ```sh
   git checkout master && git pull
   git tag v0.1.0
   git push origin v0.1.0
   ```

5. Approve the job `publish` when GitHub asks for a review of the deployment to `npm`.

The workflow does the following, and stops at the first step that fails:

| Job | Does |
| --- | ---- |
| `verify` | Everything CI runs on a push, on the tagged commit |
| `publish` | Stops for a commit that is not on `master`, which catches a mistake and not an attack, runs the release check, and publishes both packages to npm with provenance; a version npm already has is not published again |
| `smoke` | Installs the version from npm on Linux and Windows and builds the site of the tutorial. Nothing tests macOS: with a Mac at hand, run `npm run smoke -- statosphere@<version>` there |
| `announce` | Makes the GitHub release from the section of the changelog |

A version on npm cannot be replaced. When `smoke` fails, deprecate the version with `npm deprecate statosphere@<version> "<reason>"` and release a patch.

## How npm knows the workflow

Through trusted publishing: npm trusts the workflow `release.yml` of `eDonec/statosphere`, run in the environment `npm`, and no token is stored. This is set up for both packages. See it with:

```sh
npm trust list statosphere
npm trust list create-stato-site
```

A change to the name of the workflow, the repository or the environment breaks the trust. Remove the old one with `npm trust revoke <package> --id=<trust-id>` and set it up again for each package, with an account that has two-factor authentication; npm answers 403 to one that does not:

```sh
npm trust github <package> --file release.yml --repo eDonec/statosphere --env npm --allow-publish
```

Everyone who can push to the repository can push a changed workflow, so who may publish is decided by the settings of the environment `npm`, on GitHub under Settings, Environments: a required reviewer, and deployment from tags `v*` only. Do not add an npm token to the secrets of the repository: a workflow on any branch can read it and publish without the review.

When `publish` fails because npm refuses the workflow, correct the trust and run the failed jobs again. A new version can take minutes to appear on npm: `0.0.1` took three. `smoke` waits ten; when it fails because the version is not there yet, run the failed jobs again.

## The guides

The guides are pages of www.statosphere.dev under `/docs`, written in litetile. The code four of them show is also in `examples/guides/`, where the tests build it: change it there and on the page. The release check reads the Markdown copy of each of those pages, at its address with `.md`, and names every file and report the page does not show. One on the list of drafts does not stop the release. It also asks that each page of the site the readme links to exists. It does not read the text of a guide.

## The pages of the diagnostics

Each code has a page at `https://www.statosphere.dev/diagnostics/ss<code>`, made in litetile from its template "Error code page". An error prints the address without `www`, which has to redirect. The site is edited by hand: a message that changes in `src/compiler/diagnostics/` has to be changed there too. The release check asks only that each page exists and names its code, or is on the list of drafts.
