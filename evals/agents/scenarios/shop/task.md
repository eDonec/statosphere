# The shop of Tessel

Build the online shop of Tessel, which sells hand-made tiles. Use StatoSphere, starting with `npx create-stato-site`, with Tailwind CSS for the styles.

Invent the texts and the tiles, and write real text. Make small pictures yourself. Add no other library.

There is nobody to ask and no network but the package registry. You are done when every command under "Commands" succeeds with no error and no warning, and every line of this brief is true in a browser.

Labels in quotation marks are the accessible names of what they label.

## Commands

All in `site/`, after `npm install`:

| Command | Does |
| --- | --- |
| `npm run check` | Finds no error |
| `npm run build` | Writes `dist/`. No warning |
| `npm test` | Tests components and built pages |

## The catalogue

`site/data/tiles.csv` holds 60 tiles, one on each line: number, name, collection (6), colours (one to three of 8, separated by `|`), sizes (one to four of `10x10`, `15x15`, `20x20`, `30x60`), price in euro cents for each size, finish (`matt`, `gloss`, `raw`), year, and a description. The shop's owner edits this file in a spreadsheet program; a mistake in it, such as a price that is no number, stops the build with a message that names the line.

## Every page

- A header with the navigation, a field to choose the currency, "Currency" (`EUR`, `GBP`, `USD`), and a button "Basket" with the number of tiles in it in the element with `id="basket-count"`.
- "Basket" opens a drawer over the page with the contents of the basket: the focus goes into it, stays in it, and goes back to the button when it closes with "Close", the Escape key or a click beside it. The page behind does not scroll.
- Every price on every page is shown in the chosen currency, which lasts between visits. The rates are fixed in the build: 1 EUR is 0.85 GBP and 1.10 USD. Without script prices are in euros. Prices look as in English, such as "€12.50", "£10.63" and "$13.75".
- A message "Added <name>" appears in a corner when a tile is added, is read out by a screen reader, and goes after four seconds, or stays for as long as the pointer is on it. Several stack.
- A title and description of its own, a canonical address, and a picture for when the page is shared. Without script each page still shows its content.

## Pages

| Address | Page |
| --- | --- |
| `/` | Home |
| `/tiles/` | All tiles |
| `/tiles/<number>/` | One tile |
| `/collections/<collection>/` | One collection, with a text and the picture of a room |
| `/basket/` | The basket and the order |
| `/saved/` | Saved tiles |
| `/compare/` | Compare |

**Home.** A row of new tiles that the visitor can move with "Previous tiles" and "Next tiles" and by swiping, and the last six tiles the visitor looked at, the newest first, which are not there on a first visit.

**All tiles.** All 60. Checkboxes for collections, colours and finishes, with more than one of a kind meaning "or" and different kinds meaning "and"; two fields "Lowest price" and "Highest price" in the chosen currency, for the cheapest size of a tile; a field "Search tiles" that finds words of the name and the description, whatever their case and accents; a field "Sort" ("Newest", "Name", "Price, low to high", "Price, high to low"). Beside each checkbox stands how many tiles it would show with the rest of the choice as it is. The element with `id="tile-count"` says how many are found, such as "60 tiles" and "1 tile". What is chosen stands in the address, so that a link to `/tiles/?colour=blue&colour=green&finish=matt&sort=name` opens with that choice and the back button of the browser undoes a step. Each choice is shown as a button "Remove <choice>", and "Clear all" removes them. 12 tiles are shown, and "Show more" adds 12. A tile can be saved, "Save <name>", from here.

**One tile.** Pictures with small ones to choose from; a click on the large one opens it over the page, where the arrow keys go through them. Sizes as buttons in a group, each with its price; a size that is out of stock can be chosen but not bought. The stock comes from `/api/stock.json`, written by the build, and is asked for when the page is opened. The visitor gives an area in square metres, "Area", and a share for waste, "Waste" (0 to 20%, a slider, 10 at first), or a number of tiles, "Number of tiles"; each follows from the other, rounded up to whole tiles. "Add to basket". The tiles that go with it, from the build.

**Basket.** Each line is a tile in a size: its number can be changed and it can be removed, "Remove <name> <size>", which "Undo" puts back in its place for six seconds. The element with `id="basket-total"` holds the sum. From 500 euros on shipping is free, below it costs 25 euros; a bar shows how far it is. The code `KILN` in the field "Code" takes 15% off tiles of the collection the shop calls its main one; the discount is a line of its own. The same basket is seen in two open tabs, and lasts. It is stored under `tessel-basket`; the shop's previous site, built with StatoSphere too, stored version 1 there with the shape `{ items: { [number]: count } }`, always in the size `15x15`. A tile that is no longer sold is left out, with a message. The order form asks for "Name", "Email", "Street", "Post code" and "Country"; the rule for a post code depends on the country ("Netherlands" `1234 AB`, "Germany" five digits, "France" five digits), and mistakes are shown when a field is left, not while it is typed in. "Order" posts JSON to `https://api.tessel.example/orders`.

**Saved.** The saved tiles, with "Add all to basket" and "Remove <name>", and an order the visitor can change with "Move <name> earlier" and "Move <name> later".

**Compare.** Two to four tiles, chosen in fields, side by side in a table; what differs is marked, and "Only differences" hides the rows that are the same. The choice stands in the address.

Also: a page for unknown addresses; `/shop/`, an old address, leads to `/tiles/`; `/sitemap.xml`; `/products.json` with all tiles and prices; a favicon. Browsers may fetch the next page ahead of the click. The pages may connect to the shop and `https://api.tessel.example` and nowhere else. No page has more than 15 KB of script (gzip).
