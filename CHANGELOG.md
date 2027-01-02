# Changelog

What each version of `statosphere` changed, newest first. [Versions](https://www.statosphere.dev/docs/versions) says what a version may change.

## 0.12.2 (2027-01-02)

- **The editor shows docs for the public API.** Hover over a rune, an option of `defineConfig`, `load`, `use`, `ref`, `key` or an export of the package to read what it does, often with an example, the default or the topic of `stato guide` that says more.
- **The type of a library's config no longer refuses `scripts: "inline"` and the budgets of a page.** The build refuses them, as before, and says why.

## 0.12.1 (2027-01-02)

Faults that the charts of StatoSphere UI found.

- **A prop that a component only passes on keeps its first value.** In `function Frame({ active }) { const { rows } = $use(Rows); return <Rows.Provider value={{ rows: rows.slice(0, 2) }}><List active={active} /></Rows.Provider>; }` the component does nothing with `active` but hand it to another one, and it also reads a context. Where a page changes `active` and any other page of the site changes that context, `List` got `undefined` for `active` as the page started, and showed that until the next change. The HTML was right, and nothing was reported. A text, a list or a condition of `List` was wrong in the same way. Every version from 0.9.0 to 0.12.0 does this.
- **A function beside a context works in the browser.** Where a module holds `$context<…>(…)` and a script uses another export of it, the script had the call as it is written, `$context is not defined`, and nothing on the page started. This was so for a plain `.ts` module and for one with JSX and no live component.
- **A part that only holds a function for others ships no script where nothing on the page calls it.** This was so for a component with an element of its own. It is now also where the component returns another one, `<Card><Chart>…</Chart></Card>`, where the part that takes the function reads a context, and where that part returns an empty fragment. The component around may be one that follows state on another page. In small examples such a page loses 0.2 to 1.3 kB of script.
- **A component in the pattern of a row may stand behind a condition.** `rows.map(({ key, Icon }) => <li>{Icon ? <Icon /> : key}</li>)` stopped the build with `Icon is not defined`, where the list is in a component with state. The same holds for a name in the callback, `const Icon = row.Icon;`. Where such a tag is given state, the message names the tag and its place.
- **A list over a `$derived` that follows nothing builds beside a prop that follows state.** `sizes.map((size, i) => <Item on={active === i} />)` was refused as a text where `sizes` came from fixed rows.
- **A use without state is not refused for a use with state elsewhere.** `<List rows={fixed} shape={({ index }) => (index === 1 ? <b /> : <i />)} />` stopped with `SS1900` as soon as another page gave `List` rows in state and a function of its own. A function that is given rows in state still returns one element in every case.
- **A fixed list may be given a function that a live one leaves out.** `{draw ? draw({ index }) : <i>{index}</i>}` stopped with `SS1134` in a use without state as soon as another page gave the list rows in state, and with `SS1001` in a live row where nothing that `draw` is given follows state. The same holds for a function that the component gives to a component of its own, which stopped with `SS2025`. It also holds where the component picks the function out of a prop that takes other values too, `typeof label === "function" ? label : undefined`, beside a live use with a plain `label` or a text, `label="visitors"`, and where it writes the function after a spread, `<Bars {...box} shape={shape} />`.
- **A function given to a reader of a context follows state only where a provider around it does.** One live provider anywhere in the site made every reader of that context live with every function that any page gave it. The compiler now looks at which providers can stand around each use. Where it cannot tell, it counts the provider as live.
- **A fixed provider keeps what is around it away.** `<Rows.Provider value={{ rows: ["x", "y"] }}><List draw={draw} /></Rows.Provider>` was compiled as a list in state where any page of the site gave a provider further out rows in state, and stopped with `SS1310` and `SS1134`. The nearest provider decides now, also in a layout and through components in between.
- **A text beside a function that a use leaves out builds.** `{draw ? draw({ row }) : row}` in a component that is given state stopped with `SS1900` in a use without `draw`, although the same with an element in place of the text did build. So did a text that follows state itself, in a use with `draw`.
- **A function that makes several elements may be given where nothing follows.** `<List draw={({ row, at }) => <><b>{row}</b><i>{at}</i></>} />` stopped with `SS1001` on a page whose rows are fixed, where `List` reads them from a context and another page gives that context rows in state.
- **A function given to a reader of a context stays in the build where that context does not follow.** `<Data rows={["a", "b"]}><Text textOf={(row) => row + read()} /></Data>`, on a page with any state of its own, stopped with `SS1134` when `read` needs Node and another page gives `Data` rows in state. Without an error the page had the function and a script for `Text`, which it does not need.
- **A component that writes a provider around its children is the nearest one for them.** A fixed `<Data>` inside one whose rows are in state counted as following too.
- **The rows of a side that is not shown yet have their values.** Where a page gives a function to a list with fixed rows, and another page gives that list rows in state, a list in a side that opens later could show `null` in place of each value. 0.12.0 refused such a site.
- **An optional prop may be left out where a condition asks for it.** `{active === undefined ? <b>none</b> : <ol>{rows.map((row, at) => <li key={row}>{at === active ? `${row}!` : row}</li>)}</ol>}` stopped with `SS2020`, "found undefined", on a page that gives no `active` while the rows are in state.
- **A side that a context chooses may hold a call.** `{rows.length > 1 ? <p>{draw ? draw({ row }) : <i>many</i>}</p> : <b>one</b>}` stopped with `SS1001` where a use on another page gave `draw`, and the use with rows in state gave neither `draw` nor state.
- **A component that returns one which reads a context works under a fixed provider.** `const Leaf = ({ active }) => <Frame><b title={active}>…</b></Frame>`, where `Frame` reads a context, stopped the script with "Cannot read properties of undefined" on a page that changes `active` and whose provider is fixed, as soon as another page gave that context state. What came after it on the page did not start.
- **A function called in a row of a list in state is reported once, at the call.** `SS1310` came with an `SS1134` at each page that gave the function, also at one whose rows are fixed. `SS1310` now says to put the row into a component of its own, where the call builds. It says so too where a condition chooses the call, `{draw ? draw({ row }) : row}`, which it took for a field with the wrong type. `SS1001` says how to give a function that stands inside an object that is spread.
- **A component without JSX that calls `$use`, `$id`, `$ref` or `$derived` is told what it lacks.** With `return null` the message said that the call was no `const` at the top level. It says now that the compiler tells a component by its JSX, and to write `return <></>`.
- **`--emit redirects` leads from both forms of an old path.** `_redirects` had a line for `/movies/` and none for `/movies`, which was a 404 on hosts that compare the path as it is written. The redirect pages lead from both.

## 0.12.0 (2026-12-31)

Sites build faster, and the build shows how far it is.

- **A large site builds in a fifth of the time.** The website of StatoSphere UI, with 273 pages and 1161 modules, took 135 seconds and takes 27. What is written is the same byte for byte. A small site whose scripts share modules builds in under a third of the time, and dev starts and follows an edit sooner.
- **`stato build` says what it is doing.** Each step shows as it runs, with the modules and pages that are done, and the build ends with a summary. The lines for each page are printed with `--verbose`, and more than three warnings are shortened to a line each without it. `--report json` is as it was.
- **On Windows the build reads what a module does as it loads.** It took each one for a module that does something and missed a top-level `await`, so `SS2021` was never given and a build with modules that a plugin wrote could go on for ever.
- **`stato preview` serves the site below `base`.** It served it at `/`, where its styles and scripts were missing. `/` now leads to the base, and the printed address holds it.
- **`yarn create stato-site` works with Yarn 4 in its default mode.** It stopped at `_gitignore`, since Yarn runs the package from inside a zip file. With Yarn 1, leave out `@latest`, which that Yarn takes for a part of the program's name.

## 0.11.0 (2026-12-31)

Most of this version is about code that built and then did something else in the browser. It works now, or the build stops and says what to write.

### Breaking: what the build refuses now, and what to write instead

The code in this list built with 0.10.0, and in most cases the page then lost something or showed an old value without a message.

- **`load` in a new row or side** (`SS1330`). In a row of a list in state, or in a side that is shown later, a component with `load` may not show what follows state, from a prop or a live context: `{open && <p><Chart value={value} load="visible" /></p>}`. It stood there empty, or with an old value, until its script came. Write the `load` on a component that holds the whole row or side, or the list, or take it off. It stays allowed where all that the component shows is fixed, where what follows state goes to effects, handlers and behaviours alone, and where the page shows the side from the start.
- **State and handlers for a given component that does not take them** (`SS1331`). `<Trigger render={<Icon />} title={label} />` stops where `title` follows state or is a handler and `Icon` does not take it. The attribute or the handler was lost. Let `Icon` take the rest of its props, `const Icon = ({ children, ...rest }) => <i {...rest}>{children}</i>;`, or that one by its name. A component that takes its props whole and reads some of them, `(props) => <Named title={props.title} />`, takes those alone. The same holds for a component given to `<Slot>`.
- **Children that change for a given component that writes none** (`SS1332`). `<Trigger render={<Icon />}>{count}</Trigger>` stops where `Icon` writes no `children`. They were lost, and in a row the build stopped with an error that had no code and named `Trigger`. Write `{children}` in `Icon`.
- **A function between the tags that is called in a condition, in a row** (`SS2070`). `<Show value={text}>{(it) => it + "!"}</Show>` in a row of a list in state is refused where `Show` calls it inside a side of a condition, `{value !== "" && <i>{children(value)}</i>}`, and `value` follows state. It is so everywhere else already: only the build calls the function there. Give it as a prop, `<Show value={text} format={(it) => it + "!"} />` with `format(value)` in `Show`, or format the value where the state is. Where `Show` calls it outside a condition, `<i>{children(value)}</i>`, a row builds as before.
- **A value of the module scope that only the build changes** (`SS2022`, `SS2023`, `SS2024`). A site that builds today can stop here. The browser starts from the declaration, `const list: number[] = [];`, and a call `fill(list);` in a page or in another module that no script loads runs in the build alone, so a handler that read `list` found it empty. The build now compares what every value at the top of a module holds in the end with what it was declared with, and stops if a script keeps it: in a handler, an effect, a behaviour, or through a function, `size()` with `const size = () => list.length`. The message names the statement. A site is left alone where the script reads another member than the one that changed, `stats.word` beside `stats.seen`, where it read the value while the modules loaded and before the change, and where it only writes to it. Give the value its whole content where it is declared, `const list = make();`. If a component changes it as a page is rendered, pass the result on as a prop or as the first value of a `$state(…)`, or let client code work it out. Where a declaration calls the function that makes the change, `const two = add(2);`, it is a warning, and so it is where a timer or a promise makes it that only the build starts. Three things stay unseen: what an object keeps to itself, as private fields, the content of a `WeakMap` and the inside of an object from a package, a variable inside a function that made another, and a cache or counter that pages used as they were rendered. The tests of a site are not compared, since a test may change a value on purpose.
- **The same in a library** (`SS2022`). `renderPage` and `mount` reject where a script on the page keeps a value that the modules of the library change as they load. The message has the file and the line. Where the program or a page changes it later, `renderPage` returns the warning `SS2023` and the page is the same as before; a mount says nothing then. The way out is as in a site. It starts when the library is built again: one that was built with an older version is not compared. With all changes of this version the script of an editor, measured with gzip on the library of the tests, has 34.8 kB instead of 33.6 kB in 0.10.0, and 40.9 kB instead of 33.9 kB where the library has such values; a page for visitors has the same scripts as before.
- **A component of another library with the same file name.** `renderPage` and `mount` reject a component of a second library also where the first has a module at the same path. The page had the script and the styles of the wrong one. Give each page the manifest of the library its components come from. Both libraries have to be built with this version.
- **A copy of a value that another component's script changes** (`SS2027`). A module copies a value as it loads, `export const start = held.seen;`, and a module of another component changes it, `held.seen += 1;`. Where one of the two components has `load`, the visitor decides which module runs first, so the page could show 1 and the first click 2, without a message. In a site and in `renderPage` this stops now, with both modules and both components. Read the value where it is used, or declare it with its final value. Where both start with the page, their scripts are put in the order of the imports. In a mount any two components count as starting in no known order.
- **A change that only the browser runs** (`SS2028`, a warning). The build leaves out an import that only a handler needs. Where such a module changes a value as it loads, `held.seen += 1;`, the HTML had the value from before and the first click showed the other one, without a message. It says so now, with the statement, the component that brings it and the one that shows the value. Declare the value with its final content, or import the module for its effect in the page. A copy that such a change meets in no known order is `SS2027`, as a warning.
- **A handler that was set again in its object** (`SS2022`). `onPick={formats.pick}` or `onClick={() => formats.pick()}` stops where `pick` was set again while the modules loaded and the text does not show it: by a function that is given the object, `arm(formats)`, by a loop or by another module. The browser called the declared one. Give the object its final functions where it is declared, `const formats = { pick: () => 2 };`. Tests are not looked at, and a library is by the values that its scripts keep, as above.
- **`Object.assign` and its like at the top of a module** (`SS1134`). `Object.assign(config, …)`, `Object.defineProperty`, `Object.defineProperties` and `Reflect.set` count as a change of their first argument, as `config.size = 2;` does. Code in the browser that reads it is refused. It had the value from before. Declare the value with its content, or change a copy.

Four more things change without an error:

- Modules run in the order of their imports, as in Node and in a browser without a bundler. Where one changes a shared list as it loads, `import "./register.ts";`, that import could run after the module that reads the list, or the build, the page and a library each had an order of their own. A page can show another content than before for such code. A circle of modules follows it too. Where one of its modules waits with a top-level `await` it cannot, and the build warns and names two of them (`SS2021`).
- A page whose scripts read a list that the modules of other pages fill too, `list.push("a");`, is made with its own modules alone. Its HTML held the words of every page, and after a click only those of its own. A module that such a page loads runs once more in the build for it, so a file it reads as it loads is read again. A list that only server code reads, such as a menu, holds what all pages gave, as before.
- The ids and the names of the script files of a component that is compiled once for each thing a tag in it can be, `as: Tag = Button`, change once with this version.
- A behaviour in a new row, or in a side that is shown later, starts after the components inside its element have written their first values, and no longer before them.

### New

- A behaviour may be given a first value in a row of a list in state and in a side that is shown later, `let first = $state(open);` with `use={popover.with({ open: first })}`. The browser writes it to the element before the behaviour starts. It was `SS1900`.
- A component may give such a first value to a context of the build there, `<Field.Provider value={{ start }}>` with `let start = $state(value);`. Its readers take the value once, when the row or the side starts, and may give it to a behaviour. It was `SS1900`. A site without such a row or side pays nothing, and elsewhere a use that is given fixed values pays nothing either. A page where the component runs anyway pays as with any live prop: 447 B more script, gzipped, for a small component with a state of its own.
- A function that makes elements may stand between the tags of a component in a row of a list in state, `<List>{(item) => <Item value={item} />}</List>`, as it may in an attribute. It was `SS1310`. One that reads the row is still refused, and the message says to give the component what it reads.
- A spread of the build may stand after one that holds a live prop, `<button {...props} {...own}>`. It was `SS1900` at every use as soon as one page gave state. The build now stops only where the object holds the name of a live prop. After a live URL, `value` or `checked` it is refused as before.

### Smaller and faster

- Where one script of a site reads a namespace as an object, `import * as names`, every other script asked for a small file with the helpers of the bundler that it did nothing with. That request is gone: about 105 bytes and one file on each such page.
- A list, a branch or a choice of elements over a first value that nothing assigns, `{first.map((one) => <option key={one} value={one} />)}`, is plain HTML, as a text of it is. It made its component live and put a script on the page.
- A new row with many parts of a component that returns only a provider starts faster. Each part looked for its provider past every part before it: 20,301 steps for 200 of them, and now 202.
- A list whose finished row template holds no id no longer reads the attributes of each new row to number them, and ships less script.

### Fixed: what the visitor saw

- An assignment to a state that only handlers read wrote the page again in a component where all that follows state reads the same one. In `<details open={menu.open} onClick={() => (pressed = true)}>` the details closed as soon as a visitor opened it. Such an assignment does nothing to the page now, and the script is smaller by it.
- A text of a string that was emptied and filled again while the mouse button was down got a new text node, and Safari sent no `click` for that press. The fix is 10 bytes for each such text before compression.
- A behaviour that reads the components inside its element at its start found them empty in a new row or a side that is shown later. All that the browser makes at once is written first now. Behaviours and effects start after that, in the order they had.
- An `$effect` of a component that a function made in a row went on after the row was removed. A component that calls `$id` there stopped the build.
- A component that takes no props, `const Own = () => <i>Custom</i>`, given where another component passes state, `<Calendar nav={Own} />` with `<Nav month={month} />` inside, or used so in place, threw "Invalid value used as weak map key" at the first change, and what stood after it in that change was not updated.
- A list between the tags of a component that shows them in a hidden side, `<Box>{row.parts.map((part) => <i key={part}>{part}</i>)}</Box>` with `{open ? <p>{children}</p> : null}` in `Box`, stopped each new row of a list in state with "Cannot read properties of null", and no row appeared. Where only the new rows hide it, the whole component did not start.
- What a function between the tags gives to the component it returns was written into a hidden side before it had a value, `null + 1` as `1`, and stood there until the script of that component started.
- With `scripts: "inline"` a component could start before a stylesheet that the layout links itself had arrived, so an effect that measures found its element without styles. Such a page now ends with the script that waits, as the other modes have it. Other pages are unchanged.
- A new use of a component on one page could rename the script of a page that did not change, where the component is compiled once for each thing a tag in it can be, and visitors fetched it again. A form is named by its values now, and no longer by its number in the whole site.

- In `stato dev` a module that ran again after an edit changed a value that another module still held from before, so `list.push("b");` stood twice in the list after a change of its file. All modules start anew then. What pages counted or kept in a module goes on after every other edit, as before.

### Fixed: right code that did not build

- A text that follows state, alone between the tags of a component that shows it in a hidden side, `<Box>{n}</Box>` with `{open ? <p>{children}</p> : null}` in `Box`, stopped the build with "holds an element that another component changes". So did `a{n}b`. An element beside it, `<i>e</i>{n}`, made it build.
- A function written in the use of a component in a row, `<Box label={(one) => one.toUpperCase()} />`, was taken for one that reads the row. A component that called it in its body, `const shown = label(value);`, was refused with `SS1131` or `SS1104`.
- A constant made with `$derived` from a first value, `let first = $state(value);`, may be given to a component. It was `SS1900`, with the advice to write the `$derived` that was there.
- A function that a component gives to a context provider is called with its value where the build writes a side that is hidden or a row without an item. The build stopped with `SS1131`, or with an error of the component that read it.
- A component that takes children, gives a function to a context and writes a prop in its own elements stopped the build with an internal error where a use with fixed values stands in a side that is shown later and another use gives it state, `{on && <section><Root word="q" /></section>}`. `stato check` passed the same site. A use of such a component with fixed values has no marks in the page now, and no script unless something in it calls the function.
- A function chosen by state, `<Give fn={n > 1 ? loud : quiet} />` in `{open ? … : null}`, stopped the build where `Give` hands it to a live context or into the object of a function between its tags: "c.fn is not a function". What is worked out from it is left out of the hidden side, as for any live prop.
- A row of a list in state may test a function that comes from a context, `{format ? "yes" : "no"}`. The build stopped with "holds a function the build cannot send to the browser".
- A part in a row of a list in state may have children that change where the element given to it has its own, `<Trigger render={<Icon>mine</Icon>}>{count}</Trigger>`. Those of the element are shown. The build stopped with "which writes it nowhere".

### Fixed: messages

- A component read from the item of a constant list in a row, `{links.map((link) => <a key={link.href} href={link.href}><link.icon /></a>)}`, ended the build with `link is not defined`, or with an `SS1134` that named the icon. It is `SS1900`, as every tag read from an item is, and says to write the list in a component of its own, where it builds.
- A function that the build cannot send to the browser is `SS2025`, or `SS2026` where it comes in an object that a component hands on, with its place. It was an error without a code, and in a hidden side it came with advice about values that are `null`.
- Code that throws in a side that the page does not show yet, or in a row without an item, has the code `SS2080` and its place.
- The fix of `SS1131` for a function of a `$context.live` that is given on by its name, `fn={c.fn}`, says to write `fn={(n) => c.fn(n)}`.
- An error about state that reaches a given element names the element that has the attribute, not the part around it. One about an attribute that `<Slot>` adds says which `<Slot>`. A component on one element more than twice is told how often it is there.
- `SS1001` for `const button = <Plain />` with `return button` says to write the element out in the `return`. State or a handler on `<Slot of={<b />}>` says to write the element itself, and a context provider in the callback of a client list says to put it into a component of the row. The last two said that the component could not be found.

## 0.10.0 (2026-12-30)

- To change: give a value of the module scope its whole content where it is declared, or change a copy, `let cur = [...list];`. The build sees more of the bare statements that change such a value as the module loads, and code in the browser that reads it is `SS1134`. It silently had another value than the page.
  - Seen now: a change through a name that is assigned again only later or perhaps, `let cur = list; cur.push(1); cur = [];`, through either side of `const cur = given ?? list`, through a second name of one import, `import { list, list as again }`, and through `import * as all` beside a named import.
  - A reset ends what a name stood for where it is a statement of its own at the top of the module, `cur = [];`, or stands in every branch of an `if` with an `else` there, also of an `else if` chain. One in a condition, a function or another expression no longer does, `if (late) cur = []; cur.push(1);`.
  - Some right code is refused with it: a reset inside `try`, `finally` or a block of its own, also where that block is in a branch or around the whole `if`, a reset in every `case` of a `switch`, or in one branch where the other throws or returns, and a change that is over before the name is given the value, in an `async` function or in one that is stored.
- To change: where an attribute is given a function, `<b title={format}>` or in a spread, call the function and give what it returns, `title={format(3)}`. The build stops and names the attribute. The page held the source of the function as text.
- To change: take `load` off a use in which the component gives back several elements, or write it on a component inside. For a `Panel` that returns `title ? <Two>…</Two> : <p>…</p>`, where `Two` gives two elements, `<Panel title={<b>x</b>} load="visible" />` is `SS1900`, which names the use. 0.9.0 built it where `Panel` had nothing of its own to start there, and stopped otherwise, with or without the `load`. A use that comes to one element keeps its `load`, such as `<Trigger render={<Button />} load="visible">` where `Trigger` returns a `<Slot>`.
- To change: look at an `onInput` or `onChange` that sends or counts something. It may run once at the start, with no new event from the visitor, on a control that is bound to a prop, an expression, a context or the item of a row, when something was typed, ticked or chosen there before the script came. A control that is bound to a state variable of its own component calls nothing then, as before. More on it below.
- To change: where your host sends a `Content-Security-Policy` with hashes that you keep by hand, add `'sha256-FaFkoXjhIeCM3lyKXkAbhu1z9AUQTBId0sahMexEGEs='` to `script-src`. A page with a stylesheet and a live component has one more inline script. The policy in the page, the one in `dist/stato-manifest.json` and the `_headers` of `stato build --emit headers` hold the hash already, and `renderPage` gives it in `policy.scripts`.
- To change: a test that runs a component's script in a DOM library needs `InputEvent` and `reportError` as globals too ([testing](https://www.statosphere.dev/docs/testing)).
- `<Slot of={render ?? <button type="button" />} {...rest}>`, from `statosphere`, writes an element that the user of a component gives, `render={<Button variant="outline" />}` or `render={<a href="/x" />}`, and adds attributes, state and handlers to it. Classes and styles are joined, as texts, names or objects, both handlers run, and any other attribute of the element wins, also when the component changes it in the browser. State and handlers in the given element work too, in rows as well. A page where all is fixed holds the element alone, with no script. The prop may take a function too: `typeof render === "function" ? render({ ...rest, children }) : <Slot of={render ?? <button />} {...rest}>…</Slot>`.
- A page loads only the elements that it gives itself to a part with `render`, `as` or a function. It loaded the script of every element that any page of the site gave that part. For this a component is split where its uses differ, so a small page that shows a component with an early return in two forms may load more files, and more bytes, than before: 5 files with 923 bytes for 1 with 495 in one case.
- Fixed: a component with a `load` is fetched together with what its hidden sides hold. The first time such a side was shown it had empty texts until one more file had come.
- A component that hands its props on to a part whose props follow state in other uses no longer counts each of those names against the 31 state variables of `SS1103`.
- An attribute that follows state may stand before the props on a component too, `<Button aria-expanded={open} {...props}>`, as on an element. It was `SS1900`. The build stops where the props do hold that attribute, and it is refused as before where a use gives that name state or a handler.
- `props["aria-label"]` reads a prop that no use gives state, in a component with a live prop too. It was `SS1900`.
- `<Control of={render ?? <input />} {...rest} />`, where a component hands an element on under another name, builds. It stopped with "Cannot read properties of undefined (reading 'parent')". Such a fault of the compiler itself now names the file.
- A handler that a component hands on by `{...rest}` is heard in two more places, where it was lost with no message: beside other markup after an early return, `if (!tip) return <Plain {...rest} />; return <span><Plain {...rest} /><i>{tip}</i></span>;`, and in a component that stands further down in the file and whose first result needs no script.
- A component that is given to `<Slot>` and chooses its root by a prop, `if (!tip) return <Plain {...rest} />;`, may be given a handler or state there. The choice is made by what the given element has, `render={<Tipped tip="…" />}`, or the one after `??`.
- A component may give its state to a function that it gets as children or as a prop: `{children({ payload })}` with `<Root>{({ payload }) => <p>{payload ?? "none"}</p>}</Root>`. The function is a component of its own, with contexts, ids, effects and state, and follows what it is given. `typeof children === "function" ? children({ payload }) : children` takes both, and a use with plain children has no more script than before. It was `SS1900` and `SS1131`. The call may stand in a component of its own, `typeof children === "function" ? <Payload>{children}</Payload> : children`, also where no use gives a function.
- A live component may return itself, `depth > 0 ? <Tree depth={depth - 1} … /> : <li>…</li>`, or another one that comes back to it. The page was right, and the script stopped with "Maximum call stack size exceeded". Where it has first values or elements of its own on one element twice, the build says so.
- A component that returns `<Slot of={render ?? <span />}>` may be the row of a list of the build that state filters or sorts, alone or with an element of HTML in `render`.
- A function that a page gives to a component under any name, `<List textOf={(one) => one.name}>`, may be called in the browser too: in a handler, and for a text or an attribute that follows state, also in rows that come from state, and through a context. It was `SS1131`. Where only the build calls it, nothing is added to the page. It may read state or the item of a row, `<Days disabled={(day) => day > last} />`: what the component shows with it follows that state. One that changes state is `SS1900`: give it under a name that starts with `on`. A prop may take a function or a value, `boolean | ((day: number) => boolean)`.
- What a visitor types, ticks or chooses before the script starts, or what the browser puts back after a visit elsewhere, is kept where a control is bound to a prop, an expression, a context or the item of a row. Its `onInput` and `onChange` run once at the start, with the control as `currentTarget`; only handlers on the control itself count, and a text field that still has the focus leaves `onChange` to the browser. It is not told while the value is `null` or `undefined`. In a row of a list, also in a component there, what the browser puts back reaches the state only where the control has a `name` of its own; without one, text that was typed before a reload is replaced by what the state holds. Until now only a control bound to a state variable of its own component kept anything.
- An event of your own is heard on the element that its handler stands on, also where it does not bubble: `<div use={sortable} onRowMove={…} />` with `new CustomEvent("rowmove")`. In a row, and beside another element with the same handler, it was lost without a message.
- A component that returns the call of a prop or something else, `typeof render === "function" ? render({ … }) : <b … />`, works where no page gives it a function. A component that returned it stopped in the browser with "$Trigger is not defined".
- A part that is shown later may give a field of a context to a component that starts from it, `<Switch checked={form.on} />` in a dialog or a new row. The state begins with the value of that moment. It was `SS1900`, at a line of the library.
- A function in the value of a provider that nothing on the site reads, `value={{ size, grow: () => { size += 1; } }}`, is left out of every script. It was `SS1101`.
- A function given as `render` or `as` may read a live context. The component that takes it was told that the prop follows state, and stopped with `SS1104`.
- A function that reads state may be called in the value of a control, in a row of a list and in a side that is hidden at first, in the component that it is given to: `<input value={textOf(1)} />`. It was `SS1131`.
- Fixed: a component in a row starts where it has an optional prop that follows state beside a function, `<Side k={k} pick={pick} />` with `k?: number`. It stopped with "object null is not iterable".
- A function that a component is given may go on through a context to a component that calls it in the browser, by its name, `<Tail format={format} />` with `const { format } = $use(Fns)`, or in place, `format={(n) => format(n)}`, also where it may be `null` or absent. A live context may hold such a function alone. These were `SS1131` or `SS1900`. From a `$context.live`, `fn={c.fn}` reaches a component that writes a text or an attribute with it. One that calls it in a handler, or gives it to another context, takes it written in place, `fn={(n) => c.fn(n)}`. The advice of `SS1131` does not say so yet.
- Fixed: a live component that returns the name of an element on one side, `const button = <Plain {...rest} />; return tip ? <span>{button}</span> : button;`, is `SS1001`, as it is where that is its only result. Write the element out in each return: `return tip ? <span><Plain {...rest} /></span> : <Plain {...rest} />;`. 0.9.0 stopped too, with `SS1900`, where a use gives `tip`. Where none does, the handler of the use was lost and the page threw "Cannot set properties of undefined".
- Fixed: two builds of one site could give scripts that differ in their short names, and so in their file names, because the compiler told esbuild two things of one module and the first to arrive counted.
- A function in a field of a context may have a name that starts with `on`, `<Bar.Provider value={{ value, onPick: (n) => { … } }}>`, and readers call it as they call one named `pick`. It was `SS1131`.
- A function between the tags, `<Value>{(n) => n + unit}</Value>`, may read state. It was `SS1900`. It may also be the name of a function of the module or the component, `<Value>{upper}</Value>`; one that is imported or comes from a prop needs a prop with a name of its own where the browser calls it.
- Such a function, and a handler, may be given as a member of a constant object, `formats.price`, or of an import or a namespace, and by a constant that names another, or that chooses between two by a condition. `Object.freeze({ … })` is an object like any other. A form that the compiler cannot follow, such as `make(2)`, `formats[0]` or a name taken out of an object, is `SS1131` where it is given. A handler in one of those forms stopped the build with an error that named only the component.
- A function that the modules set again as they load, `formats.price = …`, cannot be given to a component that calls it in the browser, which would have the declared one: `SS1134`, or `SS2020` where only the render sees it, after `Object.assign(formats, …)` or a change in another module. Until now no such function could be given. Of a handler, `onPick={formats.pick}`, nothing sees the last two, because the build does not call it: the browser silently runs the declared function, as it does for `onPick={(n) => formats.pick(n)}` since before. Declare the function with its final value, or keep the object and what changes it in one module that holds no component, and import it from there.
- A use that passes no state keeps such a function in the build, whatever another page passes: the page has the bytes it would have alone, also with a provider around the reader, and `textOf={make(1)}` is no error there. Nor is it one where the component only writes a text or an attribute with the function.
- A field of a context declared `unknown` that a script reads builds where no page passes it state. It was `SS1131` unless some page did.
- An object of options may be handed on to a component whose script calls a function that the type of the object has, `<Box {...root} />` with `root?: BoxProps`, as long as no use puts a function in it. One that does is `SS2020` at that use.
- A provider with a function that is given by its name, and no other reason for a script, left the components that read its context without one: "Cannot read properties of undefined".
- A prop declared `unknown`, or an array of it, may follow state. Where a script reads it, each use that passes state is judged by the type of what it passes, and refused there (`SS1131`) when that cannot be written as JSON. A component that only writes with it takes anything, a `Date` too, and so does a use that passes no state. It was `SS1131` in the component, for every use. A type parameter that each use fills, `Gen<T>({ value }: { value: T })`, follows the same rule, and the `SS2020` for a value the page cannot hold stands at the use that gives it.
- A function field of a live context that no page gives stopped the build with `Expected ";" but found ":"` where the provider is written with the short form `value={{ month, disabled }}`.
- An optional function that no provider of a context gives is absent in client code. It was `SS1131`.
- In Safari a component could start before the stylesheets of the page had arrived, so an effect that measured an element got a wrong size. A page that links a stylesheet, yours or one of the build, and has a live component now ends with a small inline script that waits for them and removes itself. Its hash is in the policy of the page and in `policy.scripts` of `renderPage`. With `entry: "file"` nothing changes.
- In Safari a click counts when a text under the pointer is written between the press and the release, wherever it stands, as with a label that follows the press. 0.8.2 did this for rows, for the children of a component and for a prop that follows state. A text costs 33 bytes more for a number and 46 for a string; two or more in one component share a function.
- A text that something else has split, wrapped or put a comment beside shows the new value everywhere.
- A text that follows state may be a `string` in one case and a `number` in another, `{textOf ? textOf(count) : count}` or `{count ?? ""}`. It was `SS1900`.
- A function around one that follows state may be given on beside other state, `<Row k={k} textOf={(n) => textOf(n)} />` or `children({ k, textOf: (n) => textOf(n) })`. It was `SS1131`.
- The build report and `stato explain` name a context among the captures of a component, `basket { unit }`. The name was empty.
- The fix of `SS1900` for state that is read in a function given to a component names the prop: `children({ …, n })` between the tags. It always said `render({ …, ...rest })`.
- A component that wraps a part with `render ? <Part … /> : <div {...props} />` may spread into it and give a handler or state beside: `<Box {...own} onClick={…}>` and `<Badge {...props} onKeyDown={…} />` build where no use gives `render`. It was `SS1900`. Where the text does not tell what a spread holds, the error names the spread and the prop, and `render={undefined}` after it settles the matter.
- A component that reads a context may calculate on a field that follows a live prop, `{ctx.name.toUpperCase()}`, where its provider stands in a row of a client list or in a side that is hidden at first. The build failed there with `Cannot read properties of null`.
- `$use(Box)!`, `$use(Box) as T` and a pattern on them, `const { size } = $use(Box)!`, are read as `$use(Box)`. They were `SS1900`.
- A function with overloads, `function over(it: string): string;` and more above its body, may be called in the browser. The script had only the first signature, and stopped with "over is not defined".
- A chain with a `!` after an optional one, `data?.rows!.slice(from)`, is skipped where `data` is missing, as in the page. In the browser it threw "Cannot read properties of null (reading 'slice')".
- For the record, two that 0.9.0 mended and did not name: two live contexts that are given one state, which only their readers assign, threw "$out is not defined"; and a chain with a comment between, `data?.rows // all` and `.slice(from)` on the next line, threw where `data` is missing.
- A component that returns another component, `Menu({ label }) => <Group first={label} />`, hands it the first value in a row that the browser makes and in a side that was hidden. `$state(first)` stayed empty there.
- A list whose callback chooses between two rows follows the state that the second one reads too. Its script stopped with "$e4 is not defined", or the build refused a component there.
- Where a component in a row of a list, or in a side that is not shown, reads a value that is still to come, the error of the row now has a place and a way out too: `items ?? []`. It said only "Cannot read properties of null".
- The dev server finds a page that is asked for in the moment it is written. For about 70 ms after the write, and longer on a busy machine, it answered 404.
- Each module of the server build is compiled once, where it was read twice, and the constants of a module are looked up once. The test site of a component library builds in 45 seconds of processor time for 54, and was faster in each of twelve comparisons. Its documentation, 700 pages, takes about as much as before, and on a busy machine up to a fifth longer by the clock.
- A long module compiles faster where a component uses many others of the same module: with 200 of them the build takes 2.5 seconds of processor time for 6. A module of many components with several styles and lists each takes longer than before, 9.1 seconds for 7.7 with some 200 of them. Give such components files of their own.
- The 30 seconds that a page may take to render no longer include the time that a worker takes to load the site, so a slow machine or a module that loads slowly does not fail a page that never ran.
- A component that returns another one, with no other client code, is plain HTML in a use that passes it no state and no handler. It had a script on every page as soon as one use, on any page, passed it one, and stopped the build where the returned component gives several elements: "is a live component and returns …, which gives something other than one HTML element".
- A client import of a name that stands for a whole module, `import * as all from "./list"; export { all };` in a module that holds a component with a script, fails with the reason and what to do. It said only "No matching export".
- A component in a row of a list held in state may make a plain `const` from a prop that reads the item, `const first = value.trim()`, and so may one in a branch that is hidden at build. It was `SS1105`. A statement that reads such a prop is still `SS1104`. A row costs less with `$derived` there: a component with a plain constant keeps a script of its own, because what the constant calls runs once for each change, while one with `$derived` may be written into the row.
- A live component may return a static one that passes its children on or gives several elements, such as a `<DropdownMenu>` around a trigger and its content, in a row and outside one. It has a `<template>` of its own then, where its props come to that result: a part that returns `render ? <Two>…</Two> : <li>…</li>` may be the row of a list that gives no `render`. `stato check` accepted it and the build stopped with "gives something other than one HTML element", also for a page that did not use it.
- A component that hands its props on to one that chooses its result by them, such as a `<PopoverTrigger>` that takes `render`, has an element of its own in each use that comes to one, whatever other uses give. Such a use may be a side of a condition or the row of a list. It may hand on a value made of its props, `render={big ? <b>m</b> : undefined}` or `render ?? undefined`.
- A static component that one live component returns stays plain HTML with no script in its other uses.
- A component whose only client code follows its props threw "is not defined" in the browser where it had a condition between the tags of another component.
- New rows of a list held in state get ids of their own from a component that returns a provider. Each had the id of the row template.
- A component that passes its props on may be the row of a projection where another use, on any page, passes it `hidden` from state. It was `SS1900`, whose message did not say which use. The case that is left, a component that reads `hidden` for something else in a row that passes state, names it with its file and line.
- A frame, an `<embed>`, an `<object>` or a video whose `src` or `data` follows state no longer loads again when the state changes and the address stays the same: `<iframe src={step > 3 ? "/b.html" : "/a.html"}>` loaded `/a.html` at every step.
- A click in a large set of tabs, options or panels that share a context costs the browser less: Chromium gave every hidden part a new style, although only two had changed.
- A pattern on `$use` may rename a field that follows state and give it a default that is a literal: `const { size: own, mark = "none" } = $use(Box)`. It was `SS1900`.
- A constant may take a field where it reads the context, `const off = $use(Slot)?.attributes.disabled`, in place of two lines. It was `SS1900`.
- The advice of `SS1900` on a text that can be empty names a form that builds for a number too: `{String(count ?? "")}`.
- `stato guide styles` says that a condition leaves a `<template>` as a list does, and how a style looks past it.
- Of two entries of a `style` object that set the same side, `{ margin: size, "margin-top": 3 }`, the later one decides after a change too, as in the page. The browser wrote only the one that changed, so the shorthand won. A longer name that becomes `undefined` gives way to the shorthand again. Other styles compile as before.
- Fixed: a component in a row of a list, with state of its own, may read a live context that the component with the list provides. Its script stopped with "Cannot read properties of undefined", or showed the value of a provider further up, without an error.
- Fixed: `stato dev` reported `SS4001` at every load for a `style` in which two names meet and another entry follows, `{ margin: size, "margin-top": "3px", "padding-left": left }`.
- Fixed: a provider in such a row or side may read into a `$derived` or call it in its value, `const made = $derived({ in: [size] })` with `value={{ box: made.in }}` or `made.map(…)`. The build stopped with "Cannot read properties of null (reading 'in')", or `(reading 'map')`.
- Fixed: a component that reads a context with the fallback `null` and stands outside every provider, `const off = $use(Slot)?.attributes.disabled` or `slot?.close()`, threw "Cannot read properties of undefined" in the browser and lost its handlers where another component on the site makes the context follow state. The chain ends at the `?.` now, as in the page.
- Fixed: a component that shows a prop through a function of its own, `function label() { return value.toUpperCase(); }` or `const label = () => value + "!"` with `{label()}`, and has no other client code, follows the state that a page gives. Its script stopped with "value is not defined" at the first change.
- Fixed: an attribute that is on or off, such as `data-open={flags[name]}` or `inert={flags[name]}`, turned on in the browser where its value was missing, although the page had it off. A key that a `Record<string, boolean>` lacks has the type `boolean`, so nothing said so.

## 0.9.0 (2026-12-29)

### Breaking: a field of a context that is given state follows it

A field of a `$context` that a page or a component gives from state now follows that state. In 0.8 the reader kept the first value for good, and nothing said so:

```tsx
function Slider({ value, off = false }: { value: number; off?: boolean }) {
  return <div><Drawing.Provider value={{ value, off }}><Parts /></Drawing.Provider></div>;
}
function Parts() {
  const { value, ...rest } = $use(Drawing);
  return <><i>{value}</i><b>{String(rest.off)}</b></>;
}
```

With `<Slider value={at} />` and `at` in state, `<i>` stayed at the first number. Now the build stops, because the browser cannot follow `...rest`, nor a component with two root elements. Where the value should follow, read each field by its name and return one element:

```tsx
function Parts() {
  const drawing = $use(Drawing);
  return <p><i>{drawing.value}</i><b>{String(drawing.off)}</b></p>;
}
```

Where only the first value is meant, say so in the provider, and `Parts` stays as it was:

```tsx
let first = $state(value);
return <div><Drawing.Provider value={{ value: first, off }}><Parts /></Drawing.Provider></div>;
```

A reader that now follows gets a script of its own, also where its page had none for it. The error names the provider and each use between it and the state. What it can be about:

- `SS1900`, a reader that uses the context as a whole: hands it to a function or a component, `label(slot)`, takes names out of it later, `const { title } = slot`, or renames, gives a default or goes deeper in the pattern of `$use`, or writes `slot["title"]`, `slot ?? other` or `Boolean(slot)`. Read `slot.title` by name, and hand on what is needed. For the test, write `!!slot`.
- `SS1900`, a text that may be empty, `{slot?.title}` or `{slot && slot.title}` on a context that may be `null`: write `{slot?.title ?? ""}`.
- `SS1900`, a reader that returns another element, or nothing, by the field: `if (!menu.open) return null`. Return one element and choose inside it, or hide it, `<div hidden={!menu.open}>`.
- `SS1900`, a reader that takes `...rest`, spreads the field on an element, `{...slot.attributes}`, or shows it as markup: read what it needs by name, `title={slot.title}`, and make a text of a value that may be `undefined`, `{slot.label ?? ""}`.
- `SS1104`, a reader that tests the field in a statement, `if (!slot.open) throw …`: the body runs only in the build. Test it in the markup, `{slot.open ? … : …}`, or in an `$effect`.
- `SS1131`, a reader that calls a function of the context with a value that follows, `slot.format(slot.size)`, where the function itself reads no state: give what it makes as a field, `value={{ size, text: format(size) }}`.
- `SS1001`, a reader with two root elements, a fragment or text at its root: put one element around them.
- `SS1301`, a reader that makes a list from the field without a `key`: `<li key={item.id}>`.
- `SS1400`, a provider whose value is no object literal, or holds a spread that follows state or stands after a field that does: write each field out, also one that may be absent, `value={{ open, memory: kept }}`.
- `SS1131`, `SS1105` and `SS1003`, a value given as one name, `value={offer}`: each of its fields then counts as following when one does, a function or JSX in it too. Write the object in place, `value={{ attributes, children }}`, so that only what follows is followed.
- `SS1900`, `let first = $state(menu.open)` from a field that follows, in a component that stands in a branch or a row shown later: write `const first = $derived(menu.open);`, or keep the part in the page from the start, `<div hidden={!open}>` in the place of `{open && <div>}`.

### Changes

- A live component may return a context provider: `return <Menu.Provider value={{ open }}>{children}</Menu.Provider>`. It adds no element to the page. Such roots nest, stand beside each other and in a branch. It was `SS1001`.
- A field of a live provider may be any expression: a prop that follows state, a `$derived`, a handler prop, a function. It is read-only for readers, and an assignment is `SS1900`. It was `SS1400`.
- A field of a `$context` that follows state is followed by its readers. They kept the first value before, with no error. The value is then an object literal, and that field is read as `name.field` or by its plain name in a pattern. A rename, a default or a rest in that pattern, a bare `name`, a statement that reads it and another form of value, which compiled and went stale, are now errors that name the provider and the use. Fields that follow nothing, and their readers, compile as before.
- A function in a field of a context follows the state it reads, `value={{ textOf: (item) => item.name + n }}`: the components that call it while they write the page write again. Read in handlers alone, it costs nothing. One that reads no state cannot be called by a component that the browser runs (`SS1131`): give what it makes as a field, `value={{ text: show(value) }}`.
- A field that makes a new object at each read, `value={{ shown: items ?? [] }}`, a choice between two literals or a `$derived` that filters a list, is made once until what it reads changes. So is one that calls something, `value={{ id: value + next() }}`. A reader with an effect that assigns state would never come to rest otherwise.
- A text that follows a field of a context keeps its text node, as one that follows a prop does, so a press that changes it keeps its click in Safari.
- `use={behaviour.with({ first })}` takes a first value, `let first = $state(open)`. It was `SS1900`.
- A plain `const` that a component makes from a prop follows the state a page passes. It was `SS1105`. `let first = $state(value)` that nothing assigns keeps the first value, also for a constant made from it. Where such a constant calls something, as in `const own = id ?? next()`, all that read it get one value, which is made again only when what it reads has changed. `const own = id ?? $id()` keeps the id of the page; in a `$derived` the call stays `SS1900`.
- A live component may choose what it returns by a condition the build knows: `return render ? <Slot render={render} /> : <span {...props} />`, an early `return null`, several `return`s. Each is compiled for itself and takes what the uses that reach it give, and a use in which nothing is live ships no script. It was `SS1001` or `SS1900`.
- A tag that a parent chooses works in a live component: `as: Tag = Button` with components, and `as ?? Button` where `as` may be `"a"` too. It was `SS1001`, `SS1013` or, with a cast, an error of the render. A name is in lower case: `"Object"` and `"SCRIPT"` are errors.
- An only child that is one expression reaches the component as its value, as with `children={…}`: a string can be split, a function called, and `null`, `""` and `false` tested. Literal text alone is a string. It was always markup, so a function printed its source. In a `<style>` or `<script>` that a component writes around its `children`, a string is now written unescaped. A component that tests `children` now sees `<FieldError>{undefined}</FieldError>` as empty.
- A component whose root is a live component, with captured values and markup around its children, stopped the build with `Cannot create property 'write' on string ' '`.
- A row of a list held in state that is several elements, given by the component that is the row, is an error. The page was built, and its rows broke. A function of the parent that is called in such a row, `{children(item)}`, is one `SS1310` that says how to write it.
- `let first = $state(value ?? start)` that nothing assigns costs a live component nothing: it is no longer in `data-p` and has no binding, unless client code reads it, a control shows it or another component is given it.
- A component may ask whether a prop is given, `open === undefined && defaultOpen`: where the state a page passes is never `undefined`, the answer is fixed for each use and costs no script.
- `{onPick && <button onClick={() => onPick(value)}>…</button>}`, where `onPick` is a handler prop and the element reads state, compiles. It was `SS1900`, about a text.
- An error in a component that only a page makes live names every use between, up to the one that holds the state.
- `{children ? children(value) : value}`, where a page gives `children` as a function and another page passes a `value` that follows state, builds: the build calls the function and the browser writes the text. It was `SS1131` at every use. A use that has both is the new error `SS2070`, which names it. Where another prop of the use follows, such as a class, the text of the build stays and the class follows.
- Client code may read a value that can be `undefined`: an optional prop with no default, `{ open }: { open?: boolean }`, and `$state<string | undefined>(undefined)`, or `$state<string>()` for short. It arrives as `undefined`. It was `SS1131`.
- A chain that a formatter breaks after `?.`, `data?.rows` and `.slice(from)` on the next line, builds where client code takes `data?.rows` from the page. It stopped with `Unexpected "."`.
- The fix in an error is now one that builds, in four places where it did not help:
  - `SS1102` for a field of a context that its provider computes no longer says to assign it, which is refused. It says to work the value out at the provider, or to give a function too. For a change in the component body, it says that the body runs only in the build.
  - `SS1131` for a function, and for `unknown` or a type parameter, says what to write.
  - `SS1003` for a list or an object names the field that may hold JSX.
  - `SS1900` for props that are copied into an object also offers `{...props}` in JSX.

## 0.8.4 (2026-12-29)

- To change: a component with a `load` now takes along what stands in its markup. A live component or a behaviour inside was in the first script and worked at once; now its script comes with that of the outer one, and it starts straight after it.
  - Look at each `load` on a component that holds buttons, fields or other live components: until its script has come, a press on them is lost. With `load={{ media: "(…)" }}` they do nothing where the query does not match.
  - Write `load="eager"` on an inner one that must work at once. It has no handler of the outer one until that has started.
  - Children and JSX that the page gives to the component do not wait. A component that reads a live context waits for the one that provides it.
  - It holds too where the outer one gets no handler and no state, and so has no script itself. Such a `load` was dropped.
  - A library that was built with an older version keeps the old way until it is built again.
- To change: `data-w` is reserved for the compiler: a site that writes it by hand gets `SS1012`.
- `load={{ interact: id }}` starts a component or a behaviour when it or another element is first hovered, focused or touched, for a popup that is hidden until its trigger is used.
- A component that provides a live context may have a `load`: its readers wait for it. `SS2030` is left for a row of a client list whose list does not wait.
- A late component is no longer in the first script because another component of its file is.
- A page loads fewer files: a component whose code is in a chunk with others no longer has a file of its own that only names an export of that chunk.
- A late component and all the chunks it imports are fetched together. They were fetched level by level, one round trip for each.
- The rows of a list that starts late hold their props in the page, so they work when the script of the list does not arrive. They held `null`, and a page with such a list grows by that data.
- `$id()` or an address in JSX that a function called at once makes in the default of a parameter, `({ icon = (() => <b id={$id()} />)() })`, is `SS1900`. The build failed with "Cannot access '$ctx' before initialization".
- The guide says what the page budget counts: the start scripts as one text, so the files sent are more.

## 0.8.3 (2026-12-29)

- To change: in a module that holds a component with a script, a module-scope value that a bare statement changes, `let size = 1; size = 2;` or `map.set("a", 1);`, is `SS1134` where code in the browser reads it. The page had 2 and the browser 1. Write the value where it is declared, or let a function make it: `const map = make();`. An export of such a value cannot be imported by code in the browser: move it to a module without a component, with the statement.
- `export { default } from "./other"`, or a named one, of a value that the browser cannot have fails the build where client code imports it, as a direct import does. It passed, and the script stopped with "c is not defined". The error of both says why the browser cannot have the value.
- In dev, a text that reads a global whose name starts with `$`, such as `$shop.label`, before the script that makes it has run no longer reports an error as the page loads. 0.8.2 did.
- A site with many redirects and links builds faster: the documentation of a component library, with 44000 links and some hundred redirects, spent 48 of 125 seconds on checking them. So does a component with some hundred elements that follow state.

## 0.8.2 (2026-12-29)

- To change: `$id()` where the browser would run it is `SS1900`: in a handler, an effect, an expression that follows state or a row of a list in state. It compiled, and the script stopped with "$id is not defined". Write `const id = $id();` in the component, or make the row a component.
- `import "#sheet"`, where `imports` of `package.json` leads to a stylesheet, puts it in the output. It was left out with no error.
- A site opened through a link, or in a folder given by its short name on Windows (`RUNNER~1`), can use the components of a package. They were "not part of the project".
- In dev, a change of a config that the `tsconfig.json` of a linked package extends counts at the next change.
- `stato check` reports a spread that holds an attribute bound to state before it, `<p title={text} {...given}>`, where the object is written in the module. Only the build did.
- Code in the browser can import a default export that is a value, `export default size` or `export default 7`, from a module that holds a component with a script. The build stopped with "No matching export".
- In Safari a click counts on a row whose texts are written between the press and the release, as on a day of a calendar that takes the focus at the press. The text was put in the page as a new node, and Safari sends no `click` when the old one is gone. The rows of a list in state were right already; now those of a list the build knows are too, and so are a component that takes its text from a prop that follows state and a text between the tags of a component, as in `<Button>{open ? "Less" : "More"}</Button>`. A text costs 27 to 33 bytes more for a number and 46 for a string; two or more in one component share a function.

## 0.8.1 (2026-12-29)

- An attribute or a text that reads two props which follow state no longer loses one of them when the script starts: `data-both={JSON.stringify({ theme, look })}` became `{"theme":{},"look":"wide"}`. It took a prop that is also read in the rows of a list with a list or a handler of its own, in the value of a control such as `<input value={look}>`, or in a handler of a component that stands in a condition.
- In dev, a change of `paths` in a config that `tsconfig.json` extends, such as `config/base.json` or one above the site, counts at the next change. The page took the new file with the types of the old one, so a text could stay as it was with no error.
- Two keys of `paths` that agree up to their `*`, such as `lib/*` and `lib/*x`: the compiler takes the longer one, as esbuild does. A component could be built from one file and get the script of another.
- A key of `paths` may start with `#`, also for a stylesheet: `import "#/styles.css"`. The build stopped with "Cannot find module".
- `SS1142` for a prop that may be `null` advises on the type of the prop, and no longer on a first value of state.

## 0.8.0 (2026-12-29)

- `hidden="until-found"` is written as it stands, from a constant, a computed value, a spread and a binding. It was written as `hidden`, so the search of the browser never found the text.
- A style name in camel case, `style={{ backgroundColor: x }}`, is an error that names the right one, `"background-color"`. It compiled and the browser ignored it. The build refuses an object written in the `style` of an element. An object that comes from elsewhere, as through a prop, is only an error of its type, in an editor and in `stato check`.
- `style` and `class` may follow state and be `undefined`, `null` or `false`: the element then has no such attribute, as in `style={on && "color: red"}`. It was `SS1900`.
- A condition that reads only whether a handler is given, `{onPick !== undefined ? <b>{n}</b> : <i>{n}</i>}`, is one that the build knows. It was `SS1900`. In a row the browser makes it was `SS1131` where no use of the component gives `onPick`; the row now shows what it shows without one. The error of a text whose type is no text now names what it follows, and the parent that passes it.
- `onClick={(event) => onPick?.(event, id)}` on an element ships no script where a use of the component does not give `onPick` and it has nothing else to do.
- A site from `create-stato-site` can import from `src/` with `@/`, as in `import { Card } from "@/components/card"`.
- A package that a library of the workspace imports is found from the library, as Node does. It was looked up from the site, so with pnpm the build stopped with "Cannot find package". One that is not installed for the library, such as a peer dependency of a linked library, is still found from the site. A linked library with a `node_modules` of its own now uses its own copy in the build too, as it did in the browser: a package that keeps something in memory for both, such as a registry, has two instances. Make it a peer dependency that is not installed for the library, or link both to one folder.
- `import "@/styles.css"` finds a stylesheet by the `paths` of `tsconfig.json`. The build stopped with "Cannot find module".
- A dev server starts as fast for a site that imports its own modules by an alias of `paths`, such as `@/`, as for one that imports them by path. A large site waited five times as long.
- A component may take an optional `value` or `checked` and give it to an `<input>`, `<select>` or `<textarea>`, alone or in a spread. A use that passes none leaves the control alone: what the visitor typed and the `selected` option stay. It was `SS1142`. State that becomes `undefined` or `null` leaves it alone too, as a spread on an `<input>` did, so the last text or tick stays, and `""` or `false` empties it.
- A spread on a `<select>` or `<textarea>` may hold `value`. It marks the option or is the text. It was a build error.
- A `<select>` with a `value` and another attribute that follow props no longer sets that attribute when its script starts. A `disabled` that followed a prop turned the control off until the prop changed.
- A component whose list is fixed on one page and follows state on another is plain HTML on the first: no marker, data, `<template>` or script.
- The row of a list that the build knows may be a component that puts its props on its element: `<TableRow key={row.id}>` with `<tr {...props}>`. It was `SS1900`. It is still refused where the row gives `hidden` or a spread.
- The page of a list in state is smaller where its rows hold components with a script or a list of their own. The data of a row is in the list alone, and a list in a row has its template once. A page of 1000 rows went from 661 KB to 335 KB, and one with a list in each row from 962 KB to 591 KB.
- The error for a component that writes what a row gives it nowhere, or more than once, names the component and the prop, with line and column. So does the one for a component whose rows hold itself.
- A component may return one whose event handler reads a prop and whose children stand before other elements: `<Watch name="a"><Chip onPress={…} /></Watch>`, where `Watch` writes `<form onChange={() => save(name)}>{children}<hr /></form>`. The build stopped with "Cannot create property 'write' on string".
- A state variable has its declared type wherever it is read, and no longer that of its first value. After `let on = $state(false)`, `title={!on && "a"}` wrote `title="false"`, and `href={!on && "/a"}` stopped every update of the component. After `let name: string | null = $state(null)`, `name && name.length` was an error of `stato check` and of the build, also in an attribute, where it now compiles. As a text, `{name && name.length}` is still `SS1900`, because it may be `null`.
- In dev, a component that reads a prop from state only in a handler no longer stops the update of its parent with "$flush is not defined".
- To change: a text such as `{!on && "a"}` after `let on = $state(false)` is now `SS1900`, as it is for any other boolean. It compiled, and showed "false". Write `{on ? "" : "a"}`.
- To change: a state that is declared wider than its first value has the declared type too. After `let v: string | null = $state("a")`, the text `{v}` is `SS1900`, as for `string | undefined`, `string | number` and `boolean | "mixed"`: write what stands there for the other type, `{v ?? ""}`, or `{String(v)}` for a number. After `let user: User | undefined = $state(first)`, `user.name` is an error of `stato check`, since `user` may be `undefined`.

## 0.7.0 (2026-12-29)

- A component may pass on a value that depends on whether it was given a handler, `const chosen = $derived(onPick ? value : own)` and `<Part text={chosen} />`. It was refused as state that arrives "by a way the compiler does not follow".
- A `$derived` that a flush reads three times or more, or in a row or a callback, is computed once for that flush, and not at all in a flush that changed nothing it reads. A grid of 42 days with six bindings each computed its days 252 times for a click. An expression with no call in it, and one read twice outside rows, are still computed where they are read. A value that is kept must not be changed in place, `shown.reverse()`: later readers would see it. Write `shown.toReversed()`.
- `use` may come in a spread on an element, `{...props}` or `{...{ use: bar.with({ loop: true }) }}`, so a component may hand its behaviour to an element that its caller renders. The build stopped with "It is read by the compiler".
- An element may start a live component and a behaviour: `use` on the root of a live component, or a live component that returns the element of a behaviour. The component starts first and each keeps its own `load`. It was `SS1410`, which is retired, so a page that passed state or a handler to a part of a library with a `use` could not be built. `data-u` and names that start with `data-l-` are reserved for the compiler with it: a site that writes one by hand gets `SS1012`.
- Client code may import a function that a module with a live component re-exports: `export { size } from "./size"`, renamed, or through `export *`. The build stopped with "No matching export".
- `load="idle"` starts at the latest after `load.idleTimeout`, 2 seconds unless the config says otherwise. A busy browser could put it off for ever.
- `load` may stand on an element whose `use` comes in a spread: `<nav {...props} load="visible" />`. Where no `use` arrives it is `SS1210` in the build.
- JSX with an address, a spread, a `use` or `$id()` as the default of a parameter, `({ link = <a href="/">Home</a> })`, is `SS1900` with the line and the fix. The build failed with "Cannot access '$ctx' before initialization".
- In dev, a page whose connection to the server ended reported `"undefined" is not valid JSON`, for example a frame that went to another page.
- `$id()` as the default of a parameter, `({ id = $id() })`, is `SS1900` with the line and the fix. `stato check` accepted it and the build failed.
- The callback of a `.map()` that the build renders may name a value that reads state before its `return`, `const day = days[i]!;`. It was refused.
- The script of an attribute whose value may be `undefined` or `null`, such as `data-on={rows[i].on || undefined}`, computes the value once. It computed it up to four times.
- A picture, font or other file of an installed package can be imported: `import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"`. The build stopped with "Unknown file extension".
- A component is compiled the same whether a page imports it or a module that a plugin of `esbuildPlugins` writes, such as a map of examples. A handler or a value from state given to a component behind such a module was `SS1900` in a build and in dev, and accepted by `stato check`. In dev, a change to a file in the plugin's `watchFiles` or `watchDirs` writes the module again.
- A module that a plugin writes may hold JSX and runes, for example an `onLoad` that makes a component of each `.mdx` file. It stopped with "React is not defined" or "$state is not defined". An error in one names the module and the plugin and shows the line the plugin wrote.

## 0.6.0 (2026-12-29)

- A row of a list held in state may hold what a component holds elsewhere: components with children, spreads and handlers, components in components, conditions, `$ref`, `$id` and `$client`, and a row may be such a component. `SS1311` is retired.
- A row may hold a list, at any depth, and each outer row keeps the inner rows by their keys. `SS1312` is retired.
- A row may be a condition with an element, and a key, on every side.
- A list may stand in the children of a component, `<Card>{items.map(…)}</Card>`, in a prop that holds JSX, and in a branch in either. It was `SS1900`. This holds for a list in state and for one the build renders, also where the component returns another component.
- Handlers of the same event may stand around and inside each other in a row, with `stopPropagation`. A handler of a row may be `Capture`, a name or a `refresh`.
- An attribute bound to state may stand before a spread, `<div data-align={align} {...props}>`. The build stops when the object holds the same attribute. A URL, a `value` or a `checked` still goes after the spread.
- What client code reads may be nested to any depth, such as `{ booked: [{ dayOfWeek: [0, 6] }] }`. A fourth level was `SS1131`.

## 0.5.1 (2026-12-29)

- Source without semicolons compiles to what it means. Where only a line break ended a statement, code the compiler wrote on the next line could join it: `a = 2` and then `b = 2`, both state, became a call that threw in the browser, with no error in the build. The same happened to a state read, a destructuring write or a derived value at the start of a line, and in the build to the statement before a removed `$effect` or `$client`. Source with semicolons compiles to the same bytes as before.

## 0.5.0 (2026-12-28)

- A file that is no page takes a `[param]`: `src/pages/docs/[...path].md.ts` and `src/pages/r/[style]/[item].json.ts` build one file for each entry of their `paths`, under the rules and with the errors of a page. The function gets `params` and `props` beside `routes` and `site`. Until now the build wrote one file whose name held the brackets.
- A `.ts` file with a param and no second ending, such as `[...path].ts`, is no route. It stopped the build with an error.
- A catch-all may stand before other parts of a route: `docs/[...path]/edit.tsx` and `docs/[...path]/meta.json.ts`. They were built, but `stato dev` answered 404, and with `urls: "file"` a link to them led nowhere.
- Two pages or files whose output paths differ only in case, `r/Button.json` and `r/button.json`, are `SS2003` on every system. Windows and macOS kept one of the two. The error is also given when two routes with no param write one file, such as `about.tsx` and `about/index.html.ts`.
- With `urls: "file"`, a link to a file such as `/feed.xml` or `/docs/start.md` is kept where a page like `[slug].tsx` could have that address. It became `/feed.xml.html`.
- `.md` files are served as `text/markdown`.
- A build writes its files several at a time.

## 0.4.0 (2026-12-28)

- `stato guide` prints documentation that is in the package, with no network: an overview, a page for each topic, and with `stato guide SS1102` what an error means, with refused and accepted code. An error names that command.
- `stato look` opens built pages in the Chrome, Edge or Chromium of the computer and reports errors, failed and blocked requests, components that did not start and pages that are too wide. With paths it also takes pictures.
- `stato look visits.ts` runs visits: exported functions that open pages, click, type, press keys, start with stored data, turn script off, answer requests and take pictures. The type is `Visitor`. `npx statosphere guide browser` describes it.
- `stato check` reads every module, also a component no page uses yet, and reports all errors in one run instead of the first of each module. A project that passed may now show errors in code it does not use. `--report json` prints them as JSON.
- Every refusal of the compiler has a code and a fix. Those that had none are `SS1900`.
- `SS1020` answers `useState` and the other hooks of React with what to write in their place, and `SS1151` a list of dependencies given to `$effect`. The fix of `SS1301` is the key that fits the row.
- A list may come from a `$derived` that computes its array in any way: `const rows = $derived(search(films, query))` and `{rows.map(…)}`. It was refused unless the code was a chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`.
- With `urls: "file"`, a link that already names the file of a page, such as `/blog/first.html`, is kept. A page with a parameter became `/blog/first.html.html`.
- What client code reads may have a type written with `Pick`, `Omit` or `Record`, or as `A & B`. These were `SS1131`, which now also names the part of a type that JSON cannot hold.
- `onClick={undo}` works for a function that is imported or declared outside the component, on an element and on a component. It was `SS1200` or a build error. A build that calls such an `on…` prop, `onFormat={format}`, now stops with an error, also where the function is written in place, which left the text empty: rename the prop, `format={format}`.
- Client code may read an item of an array by its number, `pictures[index]`. It was `SS1130`.
- JSX in a handler or an effect is `SS1134`. It was an error of esbuild in generated code.
- A command in a project where `statosphere` is not installed says so, instead of listing type errors.
- A live component may import `statosphere/mount`, so an editor can be a page of a site.
- `npx create-stato-site` writes an `AGENTS.md` for coding agents, and a `CLAUDE.md` that includes it.
- Tests that load the config in several threads of one process, as Vitest does with the pool `threads`, no longer fail now and then with "has no default export" or `ENOENT`.

## 0.3.0 (2026-12-28)

- A component takes handlers: `<Button onClick={() => count++}>`. It may call one, attach it to an element or pass it on. `SS1201` is retired.
- `{...rest}` and `{...props}` may hold props that follow state, on an element and on a component.
- A live component may return another component: `<IconButton>` that returns `<Button {...props} />`. Each keeps its own state and handlers.
- A branch may hold live components and behaviours: `{data && <Results data={data} />}`. A component starts when its branch is first shown. While the branch is hidden it keeps its state and its effects are paused: their cleanups run, and they run again when it is shown. `$state(data[0])` in it takes its first value when the data arrives.
- `{open && <div>{children}</div>}` works when the children hold state of the component that wrote them. `SS1320` is retired.
- `stato dev` keeps the state of a component you edit, unless the edit changes the names, types or first values of its state.
- A handler guarded by an ordinary prop, `onPick={enabled && onPick}`, reaches the child. A value under a name like `onSale` follows state. A child whose parent's condition gives it no handler is built without one.
- The build report and `?explain` name every component that shares an element.
- `data-b` and names that start with `data-p-` are reserved for the compiler. A site that writes one by hand gets `SS1012`.
- A budget that is exceeded is a warning (`SS2060`) and no longer fails the build. A script that relied on the failure must read the diagnostics.
- The starters of `create-stato-site` have new colours, those of www.statosphere.dev, and motion. A site made earlier does not change.

## 0.2.1 (2026-12-27)

- The first version of `create-stato-site` on npm. 0.2.0 published `statosphere` alone, so `npx create-stato-site` works from this version. Nothing in `statosphere` itself changed.

## 0.2.0 (2026-12-27)

- `npx create-stato-site` makes a new site. It asks for one of four starters, plain CSS or Tailwind CSS, tests or none, and npm, pnpm, yarn or bun.

## 0.1.0 (2026-12-27)

The first release.

- `stato build` compiles pages and components written in JSX and TypeScript into plain HTML, one stylesheet or several, and one small script per component that needs one. A page with no such component gets no script.
- `stato dev` serves the site, applies each edit to the open page and keeps the state of the components it did not change.
- `stato check`, `stato explain` and `stato preview` report errors, show what a component compiles to and serve the output.
- Components hold `$state`, `$derived`, `$effect`, `$ref`, `$client` and `$resource`, share state through props, contexts and stores, and choose when their script loads with `load`.
- Lists filter, sort and paginate rows the build wrote, or make their rows in the browser.
- The build writes a content security policy, checks internal links, holds sizes to a budget and lists headers and redirects for the host in a manifest.
- `statosphere/library` renders pages of prebuilt components from a program, and `statosphere/mount` shows them in an editor.
- `statosphere/test` renders and attaches components in tests.
- What the compiler cannot compile well is an error with a code, a reason and a fix. Each code has a page on [www.statosphere.dev](https://www.statosphere.dev/diagnostics).
- Node 22.18 or later. TypeScript 7.1.2 or later comes with the package.

## 0.0.1 (2026-12-27)

An early preview that holds the name on npm. Use 0.1.0 or later.
