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

const more = { title: "t" };
const about = <a {...more} href="/about/" class="c">About</a>;
const picture = <img {...more} src="/a.png" alt="" />;
const quote = <blockquote {...more} cite="/source/">Quote</blockquote>;
const form = <form {...more} action="/send/" method="post"><button {...more} formaction="javascript:alert(1)">Send</button></form>;
const plain = <span {...more} class="c" lang="en">Plain</span>;
const link = <link {...more} href="/feed.xml" />;
const go = (props: { title?: string; children?: string }, to: string) => (
  <>
    <a {...props} href={to}>go</a>
    <a {...props} href={to} />
    <a href="/before/" {...props} {...more} href={to} hreflang="en">{plain}</a>
  </>
);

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
      {about}
      {picture}
      {quote}
      {form}
      {plain}
      {link}
      {go({ title: "i", children: "from the props" }, "/about/")}
      {go({}, "javascript:alert(1)")}
    </main>
  );
}
