export function Fields({ rows, hint }: { rows: string[]; hint: boolean }) {
  let seen = $state(0);
  const root = $ref<HTMLElement>();
  const field = $ref<HTMLInputElement>();
  const note = $ref<HTMLParagraphElement>();
  const unread = $ref<HTMLElement>();
  const items = $ref.all<HTMLElement>();
  const parts = $ref.all<HTMLElement>();

  const focusField = () => field.focus();

  return (
    <section ref={root} class="fields">
      <input ref={field} aria-label="Name" />
      {hint && <p ref={note}>Hint</p>}
      <ul>{rows.map((row) => <li ref={items}>{row}</li>)}</ul>
      <i ref={unread}>unread</i>
      <b ref={parts}>one</b>
      <em ref={parts}>two</em>
      <button onClick={() => focusField()}>Focus</button>
      <button onClick={() => (seen = items.length + parts.length)}>Count</button>
      <button onClick={() => { root.title = [...items, ...parts].map((item) => item.textContent).join(" "); console.log({ note }); }}>Join</button>
      <output>{seen}</output>
    </section>
  );
}

export function Plain() {
  const box = $ref<HTMLElement>();
  return <aside ref={box}>Plain</aside>;
}

export default function Page() {
  return (
    <main>
      <Fields rows={["a", "b"]} hint={false} />
      <Plain />
    </main>
  );
}
