# The site of Northline Ferries

Build the website of Northline, which runs ferries between five harbours: Arden, Brim, Corrie, Dunmore and Eyre. Use StatoSphere, starting with `npx create-stato-site`. This folder holds only `tide-chart/`, a small script that the harbour office wrote; put it where you need it and leave its code as it is.

Invent the texts and the timetable, and write real text. Make small pictures yourself. Add no other library.

There is nobody to ask and no network but the package registry. You are done when every command under "Commands" succeeds with no error and no warning, and every line of this brief is true in a browser.

Labels in quotation marks are the accessible names of what they label.

## The host

The site is one folder of the harbour council's web space: `https://council.example/ferries/`. That web space is a plain file store. It returns a file for its exact path, such as `/ferries/timetable.html`, and nothing for a folder except that `/ferries/` gives `/ferries/index.html`. It sends no headers that we choose, knows no redirects, and sends every `.js` file as `text/plain`, so browsers refuse to run it. The site must work there completely. The content of `site/dist/` is copied into the folder `ferries/`.

## Commands

All in `site/`, after `npm install`:

| Command | Does |
| --- | --- |
| `npm run check` | Finds no error |
| `npm run build` | Writes `dist/`. No warning |
| `npm test` | Tests components and built pages |

## Every page

- A header with the navigation and a footer. The link of the page the visitor is on is marked for people who see it and for those who do not.
- A strip with the state of the service, read from `api/service.json`, a file the site's build writes with the shape `{ "level": "normal" | "delays" | "stopped", "text": string }`. It is asked for again every 20 seconds, but not while the page is in a tab that nobody sees. The element with `id="service"` holds the text. While the file cannot be read, the last known text stays and "Not up to date" is shown beside it.
- A button "Larger text", pressed or not, that lasts between visits and is there from the first moment of the next page.
- A title and description of its own and a canonical address. Without script each page still shows its content, and says so where a feature needs script.

## Pages

| Address | Page |
| --- | --- |
| `/ferries/` | Home |
| `/ferries/timetable.html` | The timetable |
| `/ferries/harbours/<harbour>.html` | One harbour, five pages out of one file |
| `/ferries/book.html` | Booking |
| `/ferries/fares.html` | Fares |
| `/ferries/contact.html` | Contact |

`/ferries/times.html` is an old address and leads to the timetable.

**Home.** The next three departures from the harbour that is chosen in the field "Leaving from". Each says in how many minutes the ferry leaves, and that stays right while the page is open; one that has left makes room for the next. The timetable is the same every day, and times are those of `Europe/London` wherever the visitor is. The list has `id="next"`, with one `<li>` for each departure. A map, drawn as SVG, shows the five harbours and the routes: a harbour that has the pointer or the focus is highlighted together with its routes, its name and number of routes are written under the map in the element with `id="map-text"`, and a click or the Enter key leads to its page.

**Timetable.** One table with at least 60 sailings: number, from, to, leaves, arrives, days, ship. Fields "From" and "To" and a group of checkboxes, one for each day ("Monday" to "Sunday"), narrow it; with no day checked, all days count. A click on the head of the columns "Leaves" and "Arrives" sorts, again the other way round, and the head says which way for those who cannot see it. The caption says how many sailings are shown, such as "64 sailings". The button "Swap" swaps From and To. The rows of the chosen sailings can be marked with a checkbox in each row, "Compare <number>", at most three; those stand side by side in a box under the table, with the difference in travel time to the fastest one.

**A harbour.** Facts, a picture, its departures, and the tide of the day drawn by `tide-chart`: `tideChart(element, options)` draws into an element and gives back an object with `update(options)` and `destroy()`. The visitor chooses the day with "Today" and "Tomorrow" and the unit with "Metres" and "Feet"; the chart follows without being started anew. The chart dispatches the event `tidehover` on its element when the pointer moves over it, and the element with `id="tide-now"` says the height and time. The chart's script is not loaded before the chart comes near the screen. Two harbours have a second chart, for the outer pier, that is set by itself.

**Booking.** Four steps on one page, with a list of the steps that shows the present one: "Sailing", "Travellers", "Vehicle", "Check". "Continue" goes on when the step is complete; otherwise the first field that is wrong gets the focus and its message stands beside it, connected to it. "Back" loses nothing.

1. "From", "To", "Date" (today or later, at most 90 days ahead) and one of the sailings of that day, as radio buttons. Only harbours with a direct route from the first can be chosen as the second.
2. One to six travellers: "Add a traveller" and "Remove traveller <n>", each with "Name of traveller <n>" and "Age of traveller <n>". Removing one in the middle keeps what is typed for the others. Under 5 is free, 5 to 15 costs half, 16 and over the full fare of 18 pounds.
3. "With a vehicle", a checkbox, shows the fields for one: the kind ("Bicycle" 4 pounds, "Car" 45 pounds, "Van" 70 pounds), and for a car or a van its "Registration", in capital letters while the visitor types, and "Length" in metres. Above 6 metres each metre or part of one costs 9 pounds more.
4. A summary with a change button for each step, "Change sailing" and so on, a text "Anything we should know", with the number of characters that are left out of 300, and "I accept the conditions", without which "Book" stays disabled.

The price is always shown in the element with `id="price"`, such as "£54.00". "Book" posts the booking as JSON to `https://api.northline.example/bookings`; while it is on its way the button cannot be pressed again. The answer `201` holds `{ "reference": string }`, which is shown; `409` means that the sailing is full, and the visitor goes back to the first step with everything else kept; any other failure can be tried again. A booking that is not sent survives a reload in the same tab. A visitor who leaves the page with one begun is warned by the browser.

**Fares.** A table of the build. Under it a calculator that uses the rules above, with fields "Adults", "Children" and "Small children" and the total in the element with `id="fare-total"`, such as "£27.00".

**Contact.** Questions and answers that open one at a time and need no script, and a form that works without script too: it posts to `https://api.northline.example/contact`, and with script it stays on the page and says what happened.

Also: a page for unknown addresses that the council can put to use, `/ferries/sitemap.xml`, a favicon. The pages may connect to the site and `https://api.northline.example` and nowhere else. No page has more than 12 KB of script (gzip).
