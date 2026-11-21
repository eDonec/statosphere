function Card({ title, children }: { title: string; children?: unknown }) {
  return (
    <section class="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const Badge = ({ text }: { text: string }) => <span class="badge">{text}</span>;

function Rule() {
  return <hr />;
}

export default function Page() {
  const items = ["one", "two", "three"];
  return (
    <main>
      <h1>Fish &amp; chips</h1>
      <p>
        Text on
        two lines, {"<escaped> & \"quoted\""} and {42}.
      </p>
      <Card title="Nested">
        <Badge text="new" />
        <p>Inside the card</p>
      </Card>
      <Rule />
      <p>{true}{false}{null}{undefined}Nothing before this.</p>
      <ul>{items.map((item) => <li>{item}</li>)}</ul>
      <p>
        <br />
        <input type="text" value="kept" />
        <img alt="" />
      </p>
      <>
        <span>In a fragment</span>
      </>
      {[<b>first</b>, " and ", <i>second</i>]}
    </main>
  );
}
