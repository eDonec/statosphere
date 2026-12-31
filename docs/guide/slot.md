# Add to an element that the user gives

`<Slot of={render}>` writes the element in `render`, with the attributes, state and handlers of your component.

## Add attributes, state and handlers

```tsx
import { type Children, Slot } from "statosphere";

type Given = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

export function Toggle({ render, children, ...rest }: Given) {
  let on = $state(false);
  return (
    <Slot
      of={render ?? <button type="button" />}
      {...rest}
      class={["toggle", rest.class]}
      style={{ ...(rest.style as object), "touch-action": "manipulation" }}
      aria-pressed={on}
      onClick={(event) => { rest.onClick?.(event); on = !on; }}
    >
      {children}
    </Slot>
  );
}

export const Bold = () => <Toggle render={<a href="#bold" class="link" />}>Bold</Toggle>;
```

`<Slot>` adds to the given element. Classes and styles are joined, both handlers run, the element's first, and any other attribute of the element wins, always: `<Toggle id="a" render={<a id="b" />}>` gives `id="b"`. `...rest` brings what the user wrote on `<Toggle>`. Another spread, `{...(big ? { title: "Big" } : {})}`, follows the rules it has on an element.

What you write after `{...rest}` takes its place, with no message, as in any JSX. So a part that sets `class`, `style` or a handler of its own puts the one of `rest` into it, as above. This matters most where two parts share one element, such as a tooltip on a menu button. A `class` or a `style` that the user changes with state cannot go into an array or an object here: the build says so, and one string can take both, ``class={`toggle ${rest.class ?? ""}`}``.

`render` may be a component too, `render={<Button size="sm" />}`. What `<Slot>` adds then comes to it as props, so it has to put `{...rest}` on its element and to write `{children}`. A component that drops state, a handler or children that change is refused (`SS1331`, `SS1332`).

## Take an element or a function

`<Slot>` takes both, so only the type of the prop changes:

```tsx
import { type Children, Slot } from "statosphere";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
type Render = JSX.Element | ((props: Rest) => JSX.Element);

export const Trigger = ({ render, children, ...rest }: { render?: Render } & Rest) =>
  <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;

export const Link = () => <Trigger title="Home" render={<a href="#home" />}>Home</Trigger>;
export const Own = () => <Trigger title="Home" render={(props) => <button type="button" {...props} />}>Home</Trigger>;
```

The function gets all that `<Slot>` has, the children, the state and the handlers too, and puts it on its element with `{...props}`. It is a component, so the user may join a class or call a handler in it: ``class={`mine ${props.class ?? ""}`}``. Nothing is joined for a function: what it writes after `{...props}` takes the place of what it got. In a component of yours that has to do something else for a function, ask `typeof render === "function"` first: a given element is an object.
