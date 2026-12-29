# Events

Handlers on elements, handlers given to a component, events of your own, and listeners on the window.

## On an element

A handler is an inline function or the name of a function of the component.

```tsx
export function Search() {
  let query = $state("");
  let last = $state("");

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") query = "";
    if (event.key === "Enter") last = query;
  }

  return (
    <div>
      <input
        aria-label="Search"
        value={query}
        onInput={(event) => (query = event.currentTarget.value)}
        onKeyDown={onKey}
      />
      <p>Last search: {last}</p>
    </div>
  );
}
```

- The name is `on` and the event in camel case: `onPointerDown`, `onSubmit`, `onToggle`, `onDblClick`. Add `Capture` to listen in the capture phase.
- `event.currentTarget` is typed as the element. Prefer it to `event.target`.
- A handler may be `async`. The page is updated before each `await` and at the end.
- An element also takes a function by its name, `onClick={save}`, whether it is declared in the component, declared outside it or imported. A call or a member, `onClick={make(id)}` or `onClick={actions.undo}`, is `SS1200`: write `onClick={() => run(id)}`.
- `preventDefault` and `stopPropagation` work as in the browser.
- One listener serves a whole list. You do not have to do anything for it.

## Given to a component

A prop whose name starts with `on` and a capital letter takes a handler. It runs in the parent and may change the parent's state. It is written in place or given by name, also of a function you import: `onPick={undo}`. The build cannot call it, so a function that makes a text has another name: `format={price}`, not `onFormat={price}`.

```tsx
interface ChoiceProps {
  value: string;
  chosen: boolean;
  onPick?: (value: string) => void;
}

function Choice({ value, chosen, onPick }: ChoiceProps) {
  return (
    <button type="button" aria-pressed={chosen} onClick={() => onPick?.(value)}>
      {value}
    </button>
  );
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: JSX.Element }) {
  return (
    <section>
      <h2>{title}</h2>
      <button type="button" onClick={onClose}>Close</button>
      {children}
    </section>
  );
}

export function Picker() {
  let colour = $state("red");
  let open = $state(true);

  return (
    <div>
      {open && (
        <Panel title="Colours" onClose={() => (open = false)}>
          <div>
            <Choice value="red" chosen={colour === "red"} onPick={(value) => (colour = value)} />
            <Choice value="blue" chosen={colour === "blue"} onPick={(value) => (colour = value)} />
          </div>
        </Panel>
      )}
      <p>{colour}</p>
    </div>
  );
}
```

- The child calls it in its own handler or effect, puts it on an element (`onClick={onClose}`) or passes it on. It takes no default value: write `onPick?.(value)`.
- A function under another name, such as `format={(n) => n + unit}`, is called by the build and, where client code needs it, by the browser. Written in place, it may read state where the child only writes a text or an attribute with it. Where a handler or an effect of the child calls it, that is `SS1900`: give the value beside it, as one more prop, and pass it to the function. Name it, `formats.price` too, or write it in place: what a call or an index gives is `SS1131` where the browser needs it: in a use that passes state, or where the component's own script calls it. It takes no default: write `(format ?? plain)(value)`.
- A row of a list held in state gives handlers to its components too, and they read the item of the row: `npx statosphere guide lists`.

## Events of your own

A `CustomEvent` whose name is in lower case is handled in JSX like any other, whether your code dispatches it or a widget that others wrote. Declare its handler once, in a `.d.ts` or a module of the site: `cartadd` is `onCartAdd`.

```tsx
declare global {
  namespace JSX {
    interface HandlerEvents {
      onCartAdd: CustomEvent<{ sku: string }>;
    }
  }
}

export function Shop() {
  let last = $state("");
  const button = $ref<HTMLButtonElement>();

  return (
    <div onCartAdd={(event) => (last = event.detail.sku)}>
      <button
        type="button"
        ref={button}
        onClick={() => button.dispatchEvent(new CustomEvent("cartadd", { bubbles: true, detail: { sku: "lamp" } }))}
      >
        Add
      </button>
      <p>{last}</p>
    </div>
  );
}
```

A canvas or a player that others wrote is started by a behaviour (`npx statosphere guide effects`), and its events are handled on the same element: `<canvas use={map.with({ zoom: 3 })} onMapMove={() => (moves += 1)}></canvas>`. Nothing needs `addEventListener`.

## On the window or the document

These have no element in your JSX, so they are written by hand in an effect, with a cleanup.

```tsx
export function Width() {
  let width = $state(0);

  $effect(() => {
    const measure = () => (width = innerWidth);
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  });

  return <output>{width}</output>;
}
```

A callback that assigns state updates the page when it returns, whoever calls it: a listener, a timer, an observer or a promise.
