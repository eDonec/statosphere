# Components for others to use

What a component that a page puts together may return and take: roots without an element, values that a page controls, parts that take another element.

## A root with no element

A component whose parts the page writes itself, such as `<Pop>` with `<PopTrigger>` and `<PopContent>`, returns a context provider. It adds no element.

```tsx src/components/pop.tsx
import type { Children } from "statosphere";

const PopContext = $context<{ id: string; open: boolean }>();

export function Pop({ open, defaultOpen = false, onOpenChange, children }: { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children: Children }) {
  const id = $id();
  const shown = open ?? defaultOpen;

  return (
    <PopContext.Provider value={{ id, open: shown }}>
      {children}
      {(open !== undefined || onOpenChange) && <Follow id={id} open={open} onOpenChange={onOpenChange} />}
    </PopContext.Provider>
  );
}

function Follow({ id, open, onOpenChange }: { id: string; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  $effect(() => {
    const popup = document.getElementById(id);
    if (open !== undefined) popup?.togglePopover(open);
    const tell = () => onOpenChange?.(popup?.matches(":popover-open") === true);
    popup?.addEventListener("toggle", tell);
    return () => popup?.removeEventListener("toggle", tell);
  });
  return <span hidden />;
}

export function PopTrigger({ children }: { children: Children }) {
  const pop = $use(PopContext);
  return <button type="button" popovertarget={pop.id} data-open={pop.open}>{children}</button>;
}

export function PopContent({ children }: { children: Children }) {
  const { id } = $use(PopContext);
  return <div popover id={id}>{children}</div>;
}
```

- Such a root may take any prop: `children`, a value that follows state, a handler, and `open?: boolean` that is not given. It may use them in the value of the provider and in what stands beside `{children}`, and pass them on to components there. It may have state and effects.
- Whether a prop is given is known in the build, so `(open !== undefined || onOpenChange) && …` is decided for each use. A `<Pop>` that nobody controls ships no script.
- It takes no `load`, and needs an element around it as a side of a condition, as a row of a list, and directly in `<html>`.

## Values that a page may control

You cannot know whether a page passes a constant or its state. Write the component once, as above: a `const` made from a prop, and a field of the context, follow the state of the uses that give some, also in a row of a list that reads the item. The other uses stay static.

- Parts read `const pop = $use(PopContext)` and `pop.open`, or `const { open } = $use(PopContext)`. For a field that follows, a pattern has plain names only, and `{ ...pop.attributes }` as a spread is refused: write the attributes out.
- For the first value only, `let first = $state(open ?? defaultOpen);` and never assign it. It costs nothing where no client code reads it, and `use={spin.with({ first })}` takes it. In a branch or a row, compute from it with `$derived`.
- An `if` or a call in the body runs once, in the build. It may read a first value, but not a prop that follows state (`SS1104`).
- `{children ? children(open) : ""}` takes a function between the tags. Only the build calls it, so a use that gives one needs a value that does not change.

## Another element in place of its own

```tsx src/components/press.tsx
import type { Children } from "statosphere";

type ButtonProps = Omit<JSX.IntrinsicElements["button"], "children"> & { children?: Children };

export function Press({ href, children, ...props }: ButtonProps & { href?: string }) {
  return href ? <a class="press" href={href}>{children}</a> : <button type="button" class="press" {...props}>{children}</button>;
}
```

A condition on what the build knows, an early `return null` and several `return`s are fine. Each is compiled for itself, and takes only what the uses that reach it give.

```tsx src/pages/index.tsx
import { Pop, PopContent, PopTrigger } from "../components/pop";
import { Press } from "../components/press";

function Demo() {
  let open = $state(false);
  return (
    <main>
      <Press aria-pressed={open} onClick={() => (open = !open)}>From outside</Press>
      <Press href="/">A link</Press>
      <Pop open={open} onOpenChange={(next) => (open = next)}>
        <PopTrigger>Open</PopTrigger>
        <PopContent>Text</PopContent>
      </Pop>
      <Pop>
        <PopTrigger>Free</PopTrigger>
        <PopContent>No script</PopContent>
      </Pop>
    </main>
  );
}

export default function Home() {
  return <Demo />;
}
```

## Let the user choose the element

```tsx
import type { Children } from "statosphere";

type Given = { children?: Children; "aria-pressed"?: boolean; onClick?: () => void };

const Button = ({ children, ...rest }: Given) => <button {...rest}>{children}</button>;

export function Toggle({ as: Tag = Button, children }: { as?: typeof Button | "a"; children?: Children }) {
  let on = $state(false);
  return <Tag aria-pressed={on} onClick={() => (on = !on)}>{children}</Tag>;
}
```

Write the value where it is given, `as={Card}` or `as="a"`: the compiler looks for it in the source. A function works too: `return render({ ...rest, "aria-pressed": on, children })`, given as `render={(props) => <a {...props} />}`.

## Add to an element that the user gives

```tsx
import { type Children, Slot } from "statosphere";

type Given = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

export function Toggle({ render, children, ...rest }: Given) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;
}

export const Bold = () => <Toggle render={<a href="#bold" class="link" />}>Bold</Toggle>;
```

`<Slot>` writes the given element with what it has itself. Classes and styles are joined and both handlers run, the one of the element first; any other attribute of the element wins. Take `...rest` and hand it on, also in a component that passes `render` to another: what the element has comes with it.
