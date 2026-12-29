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

- `$effect(() => { … })` is a statement of the component body, with an inline function that is not `async`. It takes no list of dependencies (`SS1151`): what it reads, also through functions of the component, is what it follows.
- It runs once at the start and after each change of what it reads. A returned function runs before the next run and when the component is hidden by a condition.
- An effect that assigns state it also reads runs again. Make sure it stops.
- For async work, call an `async` function inside it, or use `$resource`.

## Refs

- `const name = $ref<HTMLInputElement>()` and `ref={name}` on one element. Read `name.focus()`, not `name.current`, only in client code (`SS1111`).
- `const all = $ref.all<HTMLElement>()` on an element in a loop gives an array in document order.
- An element in a loop needs `$ref.all`; `$ref` there is `SS1110`.

## When the script loads

`load` on the use of a live component decides when the browser fetches its script. Its HTML is there from the start.

| Value | Loads |
| --- | --- |
| none | With the page |
| `load="visible"` | When it comes near the screen |
| `load="idle"` | When the browser has nothing to do, after 2 seconds at the latest |
| `load="interact"` | On the first hover, focus or touch. That first event is not replayed, so where a quick first tap must count take `visible` and write no script for it |
| `load={{ interact: id }}` | The same, on the element with that id too: for a popup, on the button that opens it. It may be open by then, `root.matches(":popover-open")` |
| `load={{ media: "(min-width: 60rem)" }}` | When the query matches |

- What a component with `load` writes in its own markup waits for it, even if it has no script itself. An inner one may have a `load` of its own that counts from then on. With `load="eager"` it does not wait, and has no handler of the outer one until that has started.
- What you give it as children, or as a prop with JSX, does not wait. A component that reads a live context waits for the one that provides it.
- `load` on a component with no script is `SS1210`.

## Behaviours

A `.client.ts` file is code for one element. It never runs at build time. Choose it over a component when the code has no state that the page shows: copying a text, starting a script that others wrote on an element, a canvas, an analytics call. It ships less, and it may stand around any content.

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
    <button type="button" use={copy.with({ text: link })} load="interact">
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
- To start a widget that others wrote, call it and return what stops it: `export default (canvas: HTMLCanvasElement, props: { zoom: number }) => startMap(canvas, props);`. The element may also have handlers for the events of the widget.
- `use` may also come in a spread, `<nav {...props} />` with `use` in `props`, to hand a behaviour to an element that a caller renders. The last `use` wins. `load` is written on the element, not in the spread, and holds for the `use` that arrives. Where none does, it is `SS1210`.
- The element may also be the root of a live component. The component starts first, so the behaviour sees what it wrote. Each has its own `load`: the one of the component on its tag, the one of the behaviour beside `use`.
- In a row of a list from state each row starts its own, with the same props.
- A stylesheet that the behaviour imports is linked on the pages that use it.
- `data-enhanced` is on an element once its script has started, for CSS and tests. Where a component and a behaviour share the element, it tells of the component.
- `$dev` is `true` on the dev server only.
