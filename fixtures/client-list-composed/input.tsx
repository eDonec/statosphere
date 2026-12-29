interface Entry { id: string; role: string; text: string }

function Bubble({ align = "start", class: extra, children, ...props }: { align?: string; class?: string; children?: JSX.Child; id?: string; title?: string }) {
  return (
    <div data-slot="bubble" data-align={align} class={["bubble", extra]} {...props}>
      {children}
    </div>
  );
}

function Panel({ head, children }: { head: JSX.Child; children?: JSX.Child }) {
  return <section><header>{head}</header>{children}</section>;
}

function Badge({ text }: { text: string }) {
  return <Bubble class="badge">{text}</Bubble>;
}

export function Chat({ start }: { start: Entry[] }) {
  let entries = $state(start);
  let mine = $state("user");

  return (
    <div>
      <button type="button" onClick={() => (mine = "model")}>Turn</button>
      <button type="button" onClick={() => (entries = [...entries, { id: "z", role: "user", text: "New" }])}>Add</button>
      <div>
        {entries.map((entry) => (
          <Bubble key={entry.id} align={entry.role === mine ? "end" : "start"} title={entry.text}>
            <Bubble>{entry.text}</Bubble>
          </Bubble>
        ))}
      </div>
      <ul>
        {entries.map((entry, i) => (
          <li key={entry.id}>
            <Panel head={<b>{i}: {entry.role}</b>}>
              <Badge text={entry.text} />
              <i class="fixed">Fixed</i>
              {" "}{entry.text}
            </Panel>
            <Panel head="Plain"><hr /></Panel>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return <Chat start={[{ id: "a", role: "user", text: "Hi" }, { id: "b", role: "model", text: "Hello" }]} />;
}
