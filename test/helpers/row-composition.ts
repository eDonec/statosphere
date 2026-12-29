export const chat = `import { log } from "../log.ts";

export interface Entry { id: string; role: string; text: string }
interface Part { id: string; type: string; text: string }
interface Message { id: string; parts: Part[] }

export function Bubble({ align = "start", class: extra, children, ...props }: { align?: string; children?: JSX.Child } & JSX.IntrinsicElements["div"]) {
  return (
    <div data-slot="bubble" data-align={align} class={["bubble", extra]} {...props}>
      {children}
    </div>
  );
}

function Card({ entry, onRemove }: { entry: Entry; onRemove?: (id: string) => void }) {
  let open = $state(false);
  return (
    <li class="card">
      <Bubble align={entry.role === "user" ? "end" : "start"}>{entry.text}</Bubble>
      {entry.role === "user" ? <i>you</i> : <b>model</b>}
      <button type="button" class="fold" aria-expanded={open} onClick={() => (open = !open)}>Fold</button>
      {open && <input aria-label={entry.id} />}
      <button type="button" class="remove" onClick={() => onRemove?.(entry.id)}>Remove</button>
    </li>
  );
}

function Markdown({ text }: { text: string }) {
  const root = $ref<HTMLDivElement>();
  $effect(() => {
    root.textContent = text;
    log("start " + text);
    return () => log("end " + text);
  });
  return <div class="markdown" ref={root}></div>;
}

function Field({ label }: { label: string }) {
  const id = $id();
  return <p class="field"><label for={id}>{label}</label><input id={id} /></p>;
}

function Clock({ name }: { name: string }) {
  let ready = $state(false);
  $client(() => {
    ready = true;
    log("client " + name);
  });
  return <p class="clock">{ready ? name : "wait"}</p>;
}

export function Chat() {
  let entries = $state<Entry[]>([{ id: "a", role: "user", text: "Hello" }, { id: "b", role: "model", text: "Hi" }]);
  let next = $state(0);
  return (
    <div class="chat">
      <button type="button" class="add" onClick={() => { next += 1; entries = [...entries, { id: \`n\${next}\`, role: "user", text: \`New \${next}\` }]; }}>Add</button>
      <button type="button" class="turn" onClick={() => (entries = entries.toReversed())}>Turn</button>
      <button type="button" class="swap" onClick={() => (entries = entries.map((entry) => ({ ...entry, role: entry.role === "user" ? "model" : "user", text: entry.text + "!" })))}>Swap</button>
      <button type="button" class="first" onClick={() => (entries = entries.slice(1))}>First</button>
      <div class="bubbles">
        {entries.map((entry) => (
          <Bubble key={entry.id} align={entry.role === "user" ? "end" : "start"}>
            <Bubble class="inner">{entry.text}</Bubble>
          </Bubble>
        ))}
      </div>
      <ul>
        {entries.map((entry) => (
          <Card key={entry.id} entry={entry} onRemove={(id) => (entries = entries.filter((other) => other.id !== id))} />
        ))}
      </ul>
      <div class="works">{entries.map((entry) => <Markdown key={entry.id} text={entry.text} />)}</div>
      <div class="fields">{entries.map((entry) => <div key={entry.id}><Field label={entry.text} /><Clock name={entry.id} /></div>)}</div>
    </div>
  );
}

const more = (id: string, text: string): Part => ({ id, type: "text", text });

export function Thread() {
  let messages = $state<Message[]>([]);
  let picked = $state("");
  const change = (id: string, make: (parts: Part[]) => Part[]) => {
    messages = messages.map((message) => (message.id === id ? { ...message, parts: make(message.parts) } : message));
  };
  return (
    <div class="thread">
      <button type="button" class="load" onClick={() => (messages = [{ id: "m1", parts: [more("p1", "one"), { id: "p2", type: "code", text: "two" }] }, { id: "m2", parts: [more("p1", "three")] }])}>Load</button>
      <button type="button" class="turn" onClick={() => (messages = messages.toReversed())}>Turn</button>
      <button type="button" class="new" onClick={() => (messages = [...messages, { id: "m3", parts: [more("p1", "new")] }])}>New</button>
      <output>{picked}</output>
      {messages.map((message, at) => (
        <article key={message.id}>
          <h3>{message.id}</h3>
          <button type="button" class="more" onClick={() => change(message.id, (parts) => [...parts, more(\`p\${parts.length + 1}\`, "more")])}>More</button>
          <button type="button" class="flip" onClick={() => change(message.id, (parts) => parts.toReversed())}>Flip</button>
          <button type="button" class="kind" onClick={() => change(message.id, (parts) => parts.map((part) => ({ ...part, type: part.type === "text" ? "code" : "text" })))}>Kind</button>
          <div>
            {message.parts.map((part) => (part.type === "text" ? <p key={part.id} class={{ on: picked === part.id }}>{part.text}</p> : <pre key={part.id}>{part.text}</pre>))}
          </div>
          <ol>
            {message.parts.map((part) => <li key={part.id}><input aria-label={part.id} /><button type="button" onClick={() => (picked = \`\${at}:\${message.id}:\${part.id}\`)}>{part.text}</button><Bubble>{part.text}</Bubble></li>)}
          </ol>
        </article>
      ))}
    </div>
  );
}

export function Tags() {
  let groups = $state([{ id: "g1", tags: ["x", "y"] }, { id: "g2", tags: ["x"] }]);
  let taken = $state("");
  return (
    <section class="tags">
      <button type="button" class="new" onClick={() => (groups = [...groups, { id: "g3", tags: ["q"] }])}>New</button>
      <output>{taken}</output>
      <ul>
        {groups.map(({ id, tags }) => (
          <li key={id}>
            <button type="button" class="push" onClick={() => (groups = groups.map((group) => (group.id === id ? { ...group, tags: [...tags, "z" + tags.length] } : group)))}>{id}</button>
            {tags.length > 1 ? <Bubble align={id}>{tags.join()}</Bubble> : <em>one</em>}
            <p>{tags.filter((tag) => tag !== taken).map((tag) => <Tag key={tag} tag={tag} onTake={() => (taken = tag)} />)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tag({ tag, onTake }: { tag: string; onTake: () => void }) {
  let hits = $state(0);
  return <span class="tag"><button type="button" class="hit" onClick={() => (hits += 1)}>{tag} {hits}</button><button type="button" class="take" onClick={onTake}>Take</button></span>;
}

function Count({ onHear }: { onHear?: () => void }) {
  let n = $state(0);
  return <button type="button" class="count" onClick={() => { n += 1; onHear?.(); }}>{n}</button>;
}

function Tick() {
  let n = $state(0);
  return <button type="button" class="tick" onClick={() => (n += 1)}>{n}</button>;
}

function Panels({ align, ...props }: { align: string } & JSX.IntrinsicElements["div"]) {
  let names = $state(["a", "b"]);
  return (
    <div>
      <button type="button" class="add" onClick={() => (names = [...names, "c"])}>Add</button>
      {names.map((name) => <section key={name}><Bubble align={align} {...props}>{name}</Bubble></section>)}
    </div>
  );
}

export function Passed() {
  let n = $state(0);
  return <div><button type="button" class="step" onClick={() => (n += 1)}>Step</button><Panels align={n % 2 ? "end" : "start"} title={"at " + n} /></div>;
}

export function Nested() {
  let names = $state(["a", "b"]);
  let said = $state("");
  const say = (what: string) => { said += what + " "; };
  return (
    <div class="nested" onClick={() => say("box")}>
      <output>{said}</output>
      <ul>
        {names.map((name) => (
          <li key={name} onClick={() => say("row-" + name)}>
            <button type="button" class="bubble" onClick={() => say("button-" + name)}>{name}</button>
            <button type="button" class="stop" onClick={(e) => { e.stopPropagation(); say("stop-" + name); }}>Stop</button>
            <Tick />
            <Count onHear={() => say("heard-" + name)} />
            <input class="focus" onFocus={() => say("focus-" + name)} />
          </li>
        ))}
      </ul>
      <button type="button" class="add" onClick={() => (names = [...names, "c"])}>Add</button>
    </div>
  );
}
`;

export const log = 'export const log = (what: string): void => {\n  ((window as never as { log?: string[] }).log ??= []).push(what);\n};\n';
