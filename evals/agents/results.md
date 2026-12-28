# What the trial agents showed

Ten fresh agents built five sites, two agents each, from `npx create-stato-site` and a brief that describes only the product. They had no internet, no help beyond the package and no access to this repository. `grade.ts` then opened each site in a browser.

## The run of December 2026

The packages were built from `db23ba6`. The grades are those of the corrected checks, below.

| Agent | Minutes | Turns | Cost | Runs of `stato look`, with visits | Checks passed |
| --- | --- | --- | --- | --- | --- |
| ferry-1 | 15 | 38 | $3.54 | 6, 6 | 26 of 26 |
| ferry-2 | 12 | 35 | $3.07 | 7, 6 | 25 of 25 |
| lanterna-1 | 21 | 49 | $4.78 | 8, 7 | 65 of 65 |
| lanterna-2 | 22 | 47 | $5.52 | 7, 6 | 65 of 66 |
| shop-1 | 21 | 43 | $4.35 | 8, 7 | 29 of 29 |
| shop-2 | 26 | 53 | $5.22 | 9, 8 | 29 of 29 |
| board-1 | 20 | 49 | $4.57 | 8, 7 | 28 of 28 |
| board-2 | 20 | 49 | $5.00 | 13, 12 | 28 of 28 |
| handbook-1 | 28 | 61 | $6.62 | 17, 14 | 33 of 33 |
| handbook-2 | 28 | 55 | $5.36 | 10, 6 | 33 of 33 |

- An agent took 21 minutes on average, and 15 of them were the model writing. The sites differ in size, so the times of two scenarios do not compare.
- handbook-1 lost about 6 of its 28 minutes finding the way around the empty row script, the first fault of the table below.
- lanterna-2 read compiled code of the package, to learn what `assets` of `renderPage` may be. That is its one failed check.
- Every agent used `stato look` with visits. Both board agents also wrote a browser script of their own, for a drag with the mouse, a file to choose and a full storage, which a visit cannot do.

## Lanterna twice more

Two more agents built lanterna, to see whether an agent still needs compiled code for `assets`. Neither did. The checks count one more or less with what a site holds.

| Packages from | Minutes | Turns | Cost | Runs of `stato look`, with visits | Checks passed | Not isolated |
| --- | --- | --- | --- | --- | --- | --- |
| `46f5dc5` | 29 | 57 | $5.28 | 7, 4 | 66 of 66 | It found a browser in the home folder of another user of the computer, tried it and a copy of it, and wrote a browser script of its own. The checks did not catch this |
| `0b2d1b9` | 20 | 50 | $4.80 | 12, 7 | 67 of 68 | It read the compiled code of `look`, to learn how the browser is found. That is its one failed check |

Both searched the computer for a browser before they read the guide, though one was named in `STATO_BROWSER`. The home folders of others are now hidden from an agent, and the topic `browser` starts with how the browser is found. No agent has run since that last change to the guide.

## What it exposed

| Found | By | Now |
| --- | --- | --- |
| The script of a row component was empty, with no message, when its list had a `ref`. A fix made earlier in this milestone had caused it | handbook-1 | Fixed |
| A list from a `$derived` that calls a function was refused, and the fix named what the agent had written | all ten | It compiles |
| A type written with `Pick`, `Omit`, `Record` or `&` was called no JSON, against SPEC 8.8 | four | Accepted |
| `SS1131` did not say which part of a type is refused | two | It names the part |
| `onClick={undo}` with an imported function was refused | four | It compiles |
| `pictures[index]` was refused | four | It compiles |
| With `urls: "file"`, a link to `/arden.html` became `/arden.html.html` | one | Fixed |
| The guide did not say what `assets` may be | lanterna-2 | It does |
| The guide said only in its last line how `stato look` finds the browser | both later lanterna agents | It says so at the top of the topic |
| The guide did not say to give a function the fields of a store, not the store | several | It does |

These are refused as specified, and agents found the way around: client lists inside an `<svg>`, a name of an outer loop, and a direct handler in a row.

## Faults of the checks

Twelve failed checks were wrong and not the sites. They took the import of `statosphere/register` for reading compiled code, an option of a `<select>` for a label, chose an option that was disabled, chose a tile that is not sold in the size, and took `href="index.md"`, which the brief asks for, for Markdown in the page. Whether a site uses a certain feature, or writes a `<script>` of its own, is now a note and no failure, since the briefs do not ask for either.

## Again

`node evals/agents/run.ts` starts the agents and `node evals/agents/grade.ts <folder>` grades one site.
