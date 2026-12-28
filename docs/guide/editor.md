# An editor

A page that shows a block of a library as it will be published, and changes it while its user types.

The block comes from a library: `npx statosphere guide library`. Its config has `mount: true` and it is built before the site.

`mount` renders one component in the browser, with the code of the published page. Export from the library what it shows. This is a component of a StatoSphere site:

```text
import { Text } from "my-blocks";
import library from "my-blocks/stato-library.json" with { type: "json" };
import { hole, type Mount, mount } from "statosphere/mount";

const text = hole("text", { tag: "span" });

export function Editor() {
  let tone = $state("light");
  let block = $state<Mount<Parameters<typeof Text>[0]> | null>(null);
  const canvas = $ref<HTMLDivElement>();
  const field = $ref<HTMLInputElement>();

  $client(async () => {
    block = await mount(library, canvas, Text, { text, tone }, {
      assets: "/blocks/",
      onHoles: (holes) => holes.get("text")?.append(field),
    });
  });

  $effect(() => {
    void block?.update({ text, tone });
  });

  return (
    <div>
      <input aria-label="Tone" value={tone} onInput={(event) => (tone = event.currentTarget.value)} />
      <div ref={canvas}></div>
      <input ref={field} aria-label="Text" />
    </div>
  );
}
```

## Rules

- `update(props)` changes only what differs. `dispose()` empties the element and stops its scripts.
- `mount` and `update` return promises. An error in a component rejects them and leaves the last good content in place.
- A `hole` is a value for a prop that takes JSX. It leaves an empty element where the editor puts a field of its own, which updates never touch. It is a `<div>` unless `tag` names another element that can hold content, and `class` gives it a class. Each name is used once in a mount.
- `onHoles` gets a `Map` of the elements by name each time one comes or goes. A published page has no holes: give `renderPage` the text itself.
- `assets` is where the site serves all of the library's `dist/_stato/`: copy it to `public/blocks/` before the build. Link the stylesheets of `library.stylesheets` yourself.
- The script is about 10 KB, so accept it with `budgets: { component: 12000 }`.
- The element may be in a frame of the same origin.
- The import of a `.json` file from a package needs `with { type: "json" }`, because Node reads it in the build.
