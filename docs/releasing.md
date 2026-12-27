# Releasing

For the people who publish `statosphere` and `create-stato-site`, which have one version. A version is released from a tag, by `.github/workflows/release.yml`. Nobody publishes from their own machine.

## Release a version

1. In a pull request, set `version` in `package.json` with `npm version <version> --no-git-tag-version`, set the same version in `create-stato-site/package.json` and in the range of `statosphere` in `create-stato-site/src/site.ts`, and write its section in `CHANGELOG.md`, with the date. [Versions](https://www.statosphere.dev/docs/versions) says which number to raise.
2. When the version adds a diagnostic or changes what a guide shows, publish the page on www.statosphere.dev first.
3. Run `node scripts/release-check.ts`. It prints the notes of the release, or says what is missing.
4. Merge the pull request, then tag the merge commit:

   ```sh
   git checkout master && git pull
   git tag v0.1.0
   git push origin v0.1.0
   ```

The workflow then does the following, and stops at the first step that fails:

| Job | Does |
| --- | ---- |
| `verify` | Everything CI runs on a push, on the tagged commit |
| `publish` | Stops for a commit that is not on `master`, which catches a mistake and not an attack, runs the release check, and publishes both packages to npm with provenance; a version npm already has is not published again |
| `smoke` | Installs the version from npm on Linux and Windows and builds the site of the tutorial. Nothing tests macOS: with a Mac at hand, run `npm run smoke -- statosphere@<version>` there |
| `announce` | Makes the GitHub release from the section of the changelog |

A version on npm cannot be replaced. When `smoke` fails, deprecate the version with `npm deprecate statosphere@<version> "<reason>"` and release a patch.

## How npm knows the workflow

Through trusted publishing: npm trusts the workflow `release.yml` of `eDonec/statosphere`, and no token is stored. Set it up once, on npmjs.com under the settings of the package, "Trusted publisher", or with an account that has two-factor authentication:

```sh
npm trust github statosphere --file release.yml --repo eDonec/statosphere --env npm --allow-publish
```

`npm` is the environment of the job `publish`. Everyone who can push to the repository can push a changed workflow, so who may publish is decided by the settings of that environment, on GitHub under Settings, Environments: a required reviewer, and deployment from tags `v*` only. GitHub makes the environment without either when the job first runs, so set them before the first tag. A secret of the repository can be read from any branch: keep `NPM_TOKEN` in the environment, or delete it.

Do this before the first tag. Until it is done, the workflow uses the secret `NPM_TOKEN` of the repository, a granular token that expires, and npm may hold what a token publishes. The version `0.0.1` took three minutes to appear. When `smoke` fails after ten minutes because the version is not on npm, see whether it waits for a maintainer, approve it with two-factor authentication and run the failed jobs again:

```sh
npm stage list statosphere
npm stage approve <stage-id>
```

npm can trust a workflow only for a package that exists. So `create-stato-site` is first published with the token, and then needs the same command with its own name. Once npm trusts the workflow for both packages, delete the secret and the token.

## The guides

The guides are pages of www.statosphere.dev under `/docs`, written in litetile. The code four of them show is also in `examples/guides/`, where the tests build it: change it there and on the page. The release check reads the Markdown copy of each of those pages, at its address with `.md`, and names every file and report the page does not show. It also asks that each page of the site the readme links to exists. It does not read the text of a guide.

## The pages of the diagnostics

Each code has a page at `https://www.statosphere.dev/diagnostics/ss<code>`, made in litetile from its template "Error code page". An error prints the address without `www`, which has to redirect. The site is edited by hand: a message that changes in `src/compiler/diagnostics/` has to be changed there too. The release check asks only that each page exists and names its code.
