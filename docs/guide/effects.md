# Effects, refs and scripts

Effects, timers, element refs, code that runs once, `load` for late scripts, and behaviours: code for an element without a component.

| Use | For |
| --- | --- |
| `$derived(…)` | A value made from state. Never an effect that assigns it |
| `$effect(fn)` | Work after state changed, and anything that has to be stopped: timers, listeners, `showModal()` |
| `$client(fn)` | Work once when the component starts, with no cleanup. May be `async` |
| A `.client.ts` behaviour | A widget of another package, or code on an element that is no component |

```tsx
export function Player({ src }: { src: string }) {
  let playing = $state(false);
  let seconds = $state(0);
  let wide = $state(false);
  const video = $ref<HTMLVideoElement>();
  const dialog = $ref<HTMLDialogElement>();
  let asking = $state(false);

  $client(() => {
    const query = matchMedia("(min-width: 60rem)");
    wide = query.matches;
    query.addEventListener("change", (event) => (wide = event.matches));
  });

  $effect(() => {
    if (!playing) return;
    const timer = setInterval(() => (seconds += 1), 1000);
    return () => clearInterval(timer);
  });

  $effect(() => {
    if (playing) void video.play();
    else video.pause();
  });

  $effect(() => {
    if (asking) dialog.showModal();
    else dialog.close();
  });

  return (
    <figure data-wide={wide}>
      <video ref={video} src={src} muted />
      <button type="button" onClick={() => (playing = !playing)}>{playing ? "Pause" : "Play"}</button>
      <button type="button" onClick={() => (asking = true)}>Info</button>
      <output>{seconds}</output>
      <dialog ref={dialog} onClose={() => (asking = false)}>
        <p>A film.</p>
        <button type="button" onClick={() => (asking = false)}>Close</button>
      </dialog>
    </figure>
  );
}
```

## Effects

- `$effect(() => { … })` is a statement of the component body, with an inline function that is not `async`. It takes no dependencies (`SS1151`): it follows what it reads, also through functions.
- It runs once at the start and after each change of what it reads. A returned function runs before the next run and when a condition hides the component.
- An effect that assigns state it also reads runs again. Make sure it stops.
- For async work, call an `async` function in it or use `$resource`.

## Refs

- `const name = $ref<HTMLInputElement>()` and `ref={name}` on one element. Read `name.focus()`, not `name.current`, only in client code (`SS1111`).
- `const all = $ref.all<HTMLElement>()` on an element in a loop gives an array in document order. `$ref` there is `SS1110`.

## When the script loads

`load` on a live component decides when its script is fetched. Its HTML is there from the start, and stays so until then.

| Value | Loads |
| --- | --- |
| none | With the page |
| `load="visible"` | Near the screen. In a hidden tab, once shown |
| `load="idle"` | When idle, after 2 seconds at the latest |
| `load="interact"` | On the first hover, focus or touch |
| `load={{ interact: id }}` | The same, or on the element with that id: the button of a popup, perhaps open by then: `root.matches(":popover-open")` |
| `load={{ media: "(min-width: 60rem)" }}` | When the query matches |

- **A press before the script has come is lost**, a click or a key. Write none on what may be pressed at once, `"visible"` on what is scrolled to. `"interact"` loses the first click, unless HTML does the work (`popovertarget`).
- What a component with `load` writes in its own markup waits for it. An inner one's own `load` counts from then on. With `load="eager"` it does not wait, and has no handler of the outer one until that has started.
- What you give it as children, or as a prop with JSX, does not wait. A component that reads a live context waits for the one that provides it.
- `load` on a component with no script is `SS1210`. In a new row or side with state it is `SS1900`: put it around it all.

## Behaviours

A `.client.ts` file is code for one element. It never runs at build time. Choose it over a component when the code has no state that the page shows: copying a text, a script of others, a canvas, an analytics call. It ships less and may stand around any content.

```ts src/behaviours/copy.client.ts
export default (root: HTMLElement, props: { text: string }) => {
  const copy = () => void navigator.clipboard.writeText(props.text);
  root.addEventListener("click", copy);
  return () => root.removeEventListener("click", copy);
};
```

```tsx src/components/share.tsx
import copy from "../behaviours/copy.client";

export function Share({ link }: { link: string }) {
  return (
    <button type="button" use={copy.with({ text: link })}>
      Copy the link
    </button>
  );
}
```

```tsx src/pages/index.tsx
import { Share } from "../components/share";

export default function Home() {
  return <Share link="https://example.com/" />;
}
```

- `use={fn}` or `use={fn.with(props)}` goes on an HTML element. The props are plain data.
- For a widget of others, return what stops it: `export default (canvas: HTMLCanvasElement, props: { zoom: number }) => startMap(canvas, props);`. The element may also have handlers for its events.
- `use` may also come in a spread, `<nav {...props} />` with `use` in `props`, to hand a behaviour to an element that a caller renders. The last `use` wins. `load` is written on the element, not in the spread, and holds for the `use` that arrives. Where none does, it is `SS1210`.
- The element may also be the root of a live component, which starts first, so the behaviour sees what it wrote. Each has its own `load`: on the tag of the component, and beside `use`.
- In a row of a list from state each row starts its own. Read what is inside the element when you need it, not at the start: components in a new row or a part shown later may not have written their first values yet.
- A stylesheet that it imports is linked on the pages that use it.
- `data-enhanced` is on an element once its script has started, for CSS and tests. Where a component shares the element, it tells of the component.
- `$dev` is `true` on the dev server only.
