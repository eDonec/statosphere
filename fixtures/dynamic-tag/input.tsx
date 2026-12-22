function Heading({ isH1, id, children }: { isH1: boolean; id: string; children?: unknown }) {
  const Level = isH1 ? "h1" : "h2";
  return (
    <Level id={id} class="heading">
      {children} <small>#</small>
    </Level>
  );
}

function List({ as: Kind = "ul", items }: { as?: "ul" | "ol"; items: string[] }) {
  return <Kind>{items.map((item) => <li>{item}</li>)}</Kind>;
}

function Rule({ tags }: { tags: { line: "hr" } }) {
  return <tags.line class="rule" />;
}

async function Late({ as: Tag, text }: { as: "p" | "div"; text: Promise<string> }) {
  return <Tag title="late">{await text}</Tag>;
}

export function Panel({ as: Box = "section" }: { as?: "section" | "div" }) {
  let open = $state(false);
  const Action: "button" | "summary" = "button";

  return (
    <Box class="panel">
      <Action type="button" onClick={() => (open = !open)} aria-expanded={open}>Toggle</Action>
      <p hidden={!open}>Details</p>
    </Box>
  );
}

export default function Page() {
  return (
    <main>
      <Heading isH1={true} id="top">Top</Heading>
      <Heading isH1={false} id="next">Next</Heading>
      <List items={["a", "b"]} />
      <List as="ol" items={["c"]} />
      <Rule tags={{ line: "hr" }} />
      <Late as="p" text={Promise.resolve("later")} />
      <Panel />
    </main>
  );
}
