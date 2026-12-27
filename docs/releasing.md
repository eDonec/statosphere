# Releasing

For the people who publish `statosphere`. A version is released from a tag, by `.github/workflows/release.yml`. Nobody publishes from their own machine.

## Release a version

1. In a pull request, set `version` in `package.json` with `npm version <version> --no-git-tag-version`, and write its section in `CHANGELOG.md`, with the date. [Versions](versions.md) says which number to raise.
2. When the version adds a diagnostic, publish its page on www.statosphere.dev first.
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
| `publish` | Refuses a commit that is not on `master`, runs the release check, and publishes to npm with provenance |
| `smoke` | Installs the version from npm on Linux, Windows and macOS and builds the site of the tutorial |
| `announce` | Makes the GitHub release from the section of the changelog |

A version on npm cannot be replaced. When `smoke` fails, deprecate the version with `npm deprecate statosphere@<version> "<reason>"` and release a patch.

## How npm knows the workflow

Through trusted publishing: npm trusts the workflow `release.yml` of `eDonec/statosphere`, and no token is stored. Set it up once, on npmjs.com under the settings of the package, "Trusted publisher", or with an account that has two-factor authentication:

```sh
npm trust github statosphere --file release.yml --repo eDonec/statosphere --allow-publish
```

Do this before the first tag. Until it is done, the workflow uses the secret `NPM_TOKEN` of the repository, a granular token that expires, and npm may hold what a token publishes. The version `0.0.1` took three minutes to appear. When `smoke` fails after ten minutes because the version is not on npm, see whether it waits for a maintainer, approve it with two-factor authentication and run the failed jobs again:

```sh
npm stage list statosphere
npm stage approve <stage-id>
```

Once npm trusts the workflow, delete the secret and the token.

## The pages of the diagnostics

Each code has a page at `https://www.statosphere.dev/diagnostics/ss<code>`, made in litetile from its template "Error code page". The site is edited by hand: a message that changes in `src/compiler/diagnostics/` has to be changed there too. The release check asks only that each page exists and names its code.
