function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function Item({ delay, label }: { delay: number; label: string }) {
  await wait(delay);
  const id = $id();
  return (
    <li>
      <label for={id}>{label}</label>
      <input id={id} />
    </li>
  );
}

function Late({ text }: { text: string }) {
  return <p>{wait(5).then(() => text)}</p>;
}

export default function Page() {
  const first = $id();
  return (
    <main aria-labelledby={first}>
      <h1 id={first}>Async children</h1>
      <ul>
        <Item delay={30} label="First" />
        <Item delay={10} label="Second" />
        <Item delay={20} label="Third" />
      </ul>
      <Late text="Written in place" />
      {wait(1).then(() => "after the paragraph")}
    </main>
  );
}
