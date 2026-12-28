# The planning board of Relay

Build Relay, a planning board for small teams that runs in the browser and keeps everything on the visitor's own computer. Use StatoSphere, starting with `npx create-stato-site`.

Invent the texts and the example data, and write real text. Add no other library.

There is nobody to ask and no network but the package registry. You are done when every command under "Commands" succeeds with no error and no warning, and every line of this brief is true in a browser.

Labels in quotation marks are the accessible names of what they label.

## Commands

All in `site/`, after `npm install`:

| Command | Does |
| --- | --- |
| `npm run check` | Finds no error |
| `npm run build` | Writes `dist/`. No warning |
| `npm test` | Tests components and built pages |

## Pages

| Address | Page |
| --- | --- |
| `/` | What Relay is. No script at all |
| `/board/` | The board |
| `/table/` | The same cards as a table |
| `/report/` | Charts |
| `/clock/` | Time |
| `/help/` | Help, with every key in a table |

A card has a title, a description, a column ("To do", "Doing", "Review", "Done"), a person or nobody, a colour of five, an estimate in hours, a date or none, and a list of steps that are done or not. A new visitor finds 12 example cards. The four pages show the same cards, also in two open tabs at the same time, and what is changed in one is seen in the others at once. Everything lasts between visits.

**Board.** Four columns with their cards in an order that the visitor sets. Each column says how many cards it has and the sum of their estimates, in the elements with `id="count-todo"`, `count-doing`, `count-review` and `count-done`, such as "3 cards, 7.5 h". "Doing" has a limit, three at first, that the visitor can change in the field "Limit"; more cards than that make the column say "Over the limit".

- A card is dragged with the mouse to another column or place, and a line shows where it would land. With the keyboard, when a card has the focus, the Space key picks it up, the arrow keys move it, Space puts it down and Escape puts it back where it was. Each step is read out by a screen reader.
- "Add a card to <column>" opens a field in that column; Enter adds the card and the field stays open for the next, Escape closes it.
- A double click on a title, or F2, edits it in place: Enter keeps it, Escape does not.
- "Open <title>" opens a dialog with everything about the card. The fields are "Title", "Description" and so on. Steps are added, renamed, ticked, removed and moved there, and the card on the board shows "2 of 5". The description may hold `**bold**`, `*italic*` and `https://` links, which the dialog shows as such under the field while the visitor types. What a visitor types can never become other HTML than that.
- A field "Filter cards" and a button for each person narrow what is shown, without changing the order.
- Everything that changes cards can be undone with "Undo" or Ctrl+Z and done again with "Redo" or Ctrl+Shift+Z, 50 steps back. Moving a card is one step, and so is editing a text, however long it took. The buttons are disabled when there is nothing to do.
- Ctrl+K opens a list of commands that narrows while the visitor types; arrow keys choose and Enter runs. At least: open any card by its title, go to a page, undo, change the theme.

**Table.** Every card in a row, and the field "Filter cards" as on the board. Each column can be sorted. Title, person, column, estimate and date are changed right in the table. A checkbox in each row, "Select <title>", and one in the head that selects all that are shown and is neither on nor off when some are; holding Shift selects a range. What is selected can be moved to a column, given to a person or deleted, "Delete", together, as one step to undo. The element with `id="selected"` says "3 selected". "Make 500 cards" adds as many example cards, after which typing in the filter still feels immediate.

**Report.** Three charts drawn as SVG from the cards: hours in each column, hours of each person as parts of a circle, and how many cards were done on each of the last 14 days. Each has a title and a table with the same numbers for those who cannot see it. A part that has the pointer or the focus shows its number. "Save as CSV" saves the cards to a file, "Save everything" writes a JSON file, and "Load" reads one back, after asking; a file that is not from Relay is refused with a message that says why, and changes nothing.

**Clock.** A clock for one card at a time: "Start", "Pause", "Stop". It goes on while the visitor is on another page or has closed the browser, and the time that ran shows in the title of the page and, small, in the header of every page but the first. "Stop" adds the time to the card's record, of which this page shows a list with totals for each day. The element with `id="clock"` shows it as "00:12:05".

On every page but the first: a button "Theme" that goes through "light", "dark" and "system", and the setting lasts, never flashes and is the attribute `data-theme` on `<html>`; and a message "No longer saved" when the browser refuses to store more.

The team server is optional. When the visitor fills in its address in a dialog "Settings", the pages listen for changes on `<address>/events` (server-sent events with the JSON of one card in each message), show "Connected", "Connecting" or "Not connected", and try again by themselves. The only address the pages may connect to is `https://relay.example` and what is below it.

Also: a page for unknown addresses, a favicon. The storage key is `relay`. No page has more than 20 KB of script (gzip).
