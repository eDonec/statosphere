import type { Children } from "statosphere";

function Box({ children }: { children?: Children }) {
  return <fieldset>{children}</fieldset>;
}

export function Emails() {
  let emails = $state([1]);
  let open = $state(true);
  return (
    <Box>
      <button type="button" onClick={() => (emails = [...emails, emails.length + 1])}>Add</button>
      <div>{emails.map((email) => <p key={email} onClick={() => (open = email > 1)}>{email}</p>)}</div>
      {open && <ul>{emails.map((email) => (email > 1 ? <li key={email}>{email}</li> : <li key={email}><b>One</b></li>))}</ul>}
    </Box>
  );
}

const people = [{ id: "x", age: 3 }, { id: "y", age: 1 }];

export function People() {
  let min = $state(0);
  return <Box><button type="button" onClick={() => (min += 1)}>Older</button><ul>{people.filter((person) => person.age > min).map((person) => <li key={person.id}>{person.id}</li>)}</ul></Box>;
}

export default function Page() {
  return <main><Emails /><People /></main>;
}
