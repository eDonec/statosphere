# Versions

StatoSphere is published on npm as `statosphere`. [`CHANGELOG.md`](../CHANGELOG.md) lists what each version changed.

## Before 1.0

| Version | May change |
| ------- | ---------- |
| Patch, `0.1.0` to `0.1.1` | Corrections only. A site that builds goes on building |
| Minor, `0.1.1` to `0.2.0` | Anything: the language, the config, the commands and the output. The changelog says what to edit |

`npm install statosphere` writes a range such as `^0.1.0` in your `package.json`. Before 1.0, npm reads that as "any patch of 0.1", so a minor version never arrives by itself.

## What stays the same

- An error code such as `SS1102` keeps its meaning in every version. A code that is no longer needed is not used for something else.
- Two builds of the same files with the same version, and the same version of its dependencies, write the same bytes.

## What is not covered

- `statosphere/render` is for the code the compiler writes. Do not import it.
- The names of the files under the assets folder, and the `data-*` attributes the compiler adds, can change in any version.
- The compiler has no public API yet.

## TypeScript and Node

StatoSphere brings its own TypeScript, 7.1.2 or a later 7.x. Your project does not have to use the same one. Node 22.18 or later is needed to build.
