import type { Children } from "statosphere";

const Menu = $context<{ id: string }>();

function MenuRoot({ children }: { children?: Children }) {
  const id = $id();
  return <Menu.Provider value={{ id }}>{children}</Menu.Provider>;
}

function Trigger() {
  const { id } = $use(Menu);
  return <button type="button" popovertarget={id}>Open</button>;
}

function Content({ children }: { children?: Children }) {
  const { id } = $use(Menu);
  return <div popover="auto" id={id}>{children}</div>;
}

function RowMenu({ label }: { label: string }) {
  const { length } = label;
  const text = `${label.trim()} (${length})`;
  return (
    <MenuRoot>
      <Trigger />
      <Content>{length > 3 ? <b>{text}</b> : <i>{text}</i>}</Content>
    </MenuRoot>
  );
}

function Titled({ title }: { title: string }) {
  $effect(() => {
    document.title = title;
  });
  return <MenuRoot><p>One</p></MenuRoot>;
}

export function List() {
  let items = $state([{ id: 1, name: "Ada" }]);
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id} onClick={() => (items = [...items, { id: items.length + 1, name: "Grace" }])}>
          <RowMenu label={item.name} />
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <main>
      <List />
      <RowMenu label="still" />
      <MenuRoot><p>Two</p></MenuRoot>
      <Titled title="Three" />
    </main>
  );
}
