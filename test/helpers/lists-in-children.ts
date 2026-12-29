export const lists = `import type { Children } from "statosphere";

function Box({ children, ...props }: { children?: Children } & JSX.IntrinsicElements["fieldset"]) {
  return <fieldset {...props}>{children}</fieldset>;
}

function Card({ head, children }: { head: Children; children?: Children }) {
  return <Box><header>{head}</header><div class="body">{children}</div></Box>;
}

function Twice({ children }: { children?: Children }) {
  return <div><div class="one">{children}</div><div class="two">{children}</div></div>;
}

function Never(_: { children?: Children }) {
  return <p>Nothing</p>;
}

function Fold({ children }: { children?: Children }) {
  let open = $state(true);
  return <div><button type="button" class="fold" onClick={() => (open = !open)}>Fold</button>{open && <div class="folded">{children}</div>}</div>;
}

function Row({ name, onDrop }: { name: string; onDrop: () => void }) {
  let hits = $state(0);
  return <li class="row"><button type="button" class="hit" onClick={() => (hits += 1)}>{name} {hits}</button><button type="button" class="drop" onClick={onDrop}>Drop</button></li>;
}

function Started({ name }: { name: string }) {
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });
  return <b>{ready ? name : "wait"}</b>;
}

export function Emails() {
  let emails = $state([1]);

  return (
    <Box>
      <button type="button" class="add" onClick={() => (emails = [...emails, emails.length + 1])}>Add</button>
      <div class="rows">
        {emails.map((email) => (
          <p key={email}>{email}</p>
        ))}
      </div>
    </Box>
  );
}

export function Direct() {
  let names = $state(["a", "b"]);
  let shown = $state(true);
  let picked = $state("");
  return (
    <section>
      <button type="button" class="add" onClick={() => (names = [...names, "n" + names.length])}>Add</button>
      <button type="button" class="turn" onClick={() => (names = names.toReversed())}>Turn</button>
      <button type="button" class="show" onClick={() => (shown = !shown)}>Show</button>
      <output>{picked}</output>
      <Card head={<ul class="head">{names.map((name) => <li key={name} onClick={() => (picked = name)}>{name}</li>)}</ul>}>
        {names.map((name) => <Row key={name} name={name} onDrop={() => (names = names.filter((other) => other !== name))} />)}
      </Card>
      {shown && <Box class="shown"><ul>{names.map((name) => <li key={name}><Started name={name} /></li>)}</ul></Box>}
      <Box class="held">{shown && <ul>{names.map((name) => (name === "a" ? <li key={name}>first</li> : <li key={name} class="other">{name}</li>))}</ul>}</Box>
      <Never><ul>{names.map((name) => <li key={name}>{name}</li>)}</ul></Never>
    </section>
  );
}

export function Copies() {
  let names = $state(["a", "b"]);
  let open = $state(true);
  return (
    <section>
      <button type="button" class="add" onClick={() => (names = ["n" + names.length, ...names])}>Add</button>
      <button type="button" class="open" onClick={() => (open = !open)}>Open</button>
      <Twice>
        <ul class="kept">{names.map((name) => <li key={name}><input aria-label={name} /><Started name={name} /></li>)}</ul>
        {open && <ol>{names.map((name) => (name.length > 1 ? <li key={name}><i>{name}</i></li> : <li key={name}>{name}</li>))}</ol>}
      </Twice>
      <Fold><ul class="live">{names.map((name) => <li key={name}>{name}</li>)}</ul></Fold>
    </section>
  );
}

const people = [{ id: "x", name: "Xavier", age: 3 }, { id: "y", name: "Yann", age: 1 }, { id: "z", name: "Zoe", age: 2 }];

export function Projected() {
  let min = $state(0);
  let age = $state(false);
  const shown = $derived(people.filter((person) => person.age > min).toSorted((a, b) => (age ? a.age - b.age : a.name.localeCompare(b.name))));
  return (
    <Box>
      <button type="button" class="min" onClick={() => (min += 1)}>Min</button>
      <button type="button" class="age" onClick={() => (age = !age)}>Age</button>
      <output>{shown.length}</output>
      <Twice><ul>{shown.map((person) => <li key={person.id} class={{ on: min === 0 }}>{person.name}</li>)}</ul></Twice>
    </Box>
  );
}

export function Held() {
  let min = $state(0);
  return (
    <section>
      <button type="button" class="min" onClick={() => (min += 1)}>Min</button>
      <Card head="Held">{people.filter((person) => person.age > min).map((person) => <p key={person.id} class="held">{person.name}</p>)}</Card>
    </section>
  );
}
`;
