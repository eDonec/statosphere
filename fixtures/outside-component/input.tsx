import { Head } from "statosphere";

interface Item {
  id: string;
  href: string;
  name: string;
}

const Theme = $context("light");

function Icon({ name }: { name: string }) {
  const theme = $use(Theme);
  return <i class={[name, theme]}></i>;
}

const entry = ({ id, href, name }: Item) => (
  <li>
    <a href={href} {...{ id }}>
      <Icon name={name} />
      {name}
    </a>
  </li>
);

const slotOf = (items: readonly Item[]) =>
  function Slot({ class: name }: { class?: string }) {
    return <ul class={name}>{items.map(entry)}</ul>;
  };

const mark = <Icon name="mark" />;

const extras = (color: string) => (
  <>
    <Head>
      <title>From a helper</title>
    </Head>
    <style>{`i { color: ${color} }`}</style>
    <Theme.Provider value="dark">{mark}</Theme.Provider>
  </>
);

export default function Page() {
  const Slot = slotOf([
    { id: "one", href: "/one/", name: "One & only" },
    { id: "two", href: "javascript:alert(1)", name: "Two" },
  ]);
  return (
    <main>
      {extras("red")}
      <Slot class="list" />
      {mark}
    </main>
  );
}
