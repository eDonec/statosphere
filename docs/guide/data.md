# Data

Data read at build time, and data fetched in the browser.

## At build time

This is the default. A page or a component may be `async`: the build waits for it and writes the result.

```tsx
import { readFile } from "node:fs/promises";

interface Pack {
  name?: string;
}

const pack = readFile("package.json", "utf8").then((text) => JSON.parse(text) as Pack);

export async function Name() {
  const { name = "no name" } = await pack;
  return <p>{name}</p>;
}
```

- Read files, call an API with `fetch`, or import a `.json` or `.ts` file with data. A `.json` file of a package needs `with { type: "json" }` after its name. Paths are relative to the project folder.
- Load data once in a module and share the promise. The build does not merge equal requests.
- `process.env` is for the build only. A value from it never reaches client code, unless its name starts with `PUBLIC_` (`SS1132`).
- A module that uses Node cannot be imported by client code (`SS1134`). Read the value in the component body or the page and pass it as a prop.
- A live component may also be `async`. To keep things simple, load in the page and give the live component plain data.
- Dates: format them to text at build time, and pass that.

`raw(html)` from `statosphere` writes HTML you trust, such as rendered Markdown, at build time only (`SS1031`).

```tsx
import { raw } from "statosphere";

export function Article({ html }: { html: string }) {
  return <article>{raw(html)}</article>;
}
```

## In the browser

`$resource` fetches, and keeps the loading state, the error and the order of the answers right.

```tsx
interface Seat {
  id: string;
  free: boolean;
}

export function Seats({ initial }: { initial: Seat[] }) {
  let room = $state("a");
  const seats = $resource(
    async ({ signal }) => {
      const response = await fetch(`/api/seats/${room}.json`, { signal });
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      return (await response.json()) as Seat[];
    },
    { initial },
  );

  return (
    <section aria-busy={seats.loading}>
      <button type="button" aria-pressed={room === "b"} onClick={() => (room = room === "a" ? "b" : "a")}>Other room</button>
      <button type="button" onClick={seats.refresh}>Refresh</button>
      {seats.error ? <p role="alert">The seats could not be loaded.</p> : null}
      <ul>
        {seats.value.map((seat) => (
          <li key={seat.id} class={{ free: seat.free }}>{seat.id}</li>
        ))}
      </ul>
    </section>
  );
}
```

- `const x = $resource(fetcher, options)` at the top level of a component. The fetcher is an inline function. Always pass `signal` to `fetch`.
- It has `value`, `loading`, `error` and `refresh()`, and is used only through them. `error` is `unknown`, so write `x.error ? … : null`.
- It fetches at the start, and again when state it reads changes. `{ when: "manual" }` fetches only on `refresh()`.
- `initial` is the value in the HTML. Without it `value` is `undefined` until the first answer: `{x.value && <ul>…</ul>}`.
- An HTTP error is no error until the fetcher throws.
- A failed request keeps the last `value`.
- A lookup that waits for a button is a resource too: `{ when: "manual" }` and `onClick={x.refresh}`. It reads what is typed at that moment, and an older answer never replaces a newer one.

To send something, such as a form, use an `async` handler and state:

```tsx
export function Newsletter() {
  let email = $state("");
  let state = $state<"idle" | "sending" | "done" | "failed">("idle");

  async function send(event: SubmitEvent) {
    event.preventDefault();
    state = "sending";
    try {
      const response = await fetch("/api/subscribe", { method: "POST", body: JSON.stringify({ email }) });
      state = response.ok ? "done" : "failed";
    } catch {
      state = "failed";
    }
  }

  return (
    <form onSubmit={send}>
      <input aria-label="Email" type="email" required value={email} onInput={(event) => (email = event.currentTarget.value)} />
      <button disabled={state === "sending"}>Subscribe</button>
      <p role="status">{state === "done" ? "Thank you" : state === "failed" ? "Try again" : ""}</p>
    </form>
  );
}
```

## Where an API lives

The site is files, so it has no server of its own. Two ways to have something to fetch:

- An address on another host. Allow it in the config: `csp: { "connect-src": "'self' https://api.example.com" }`.
- A JSON file the build writes, from a page file such as `src/pages/api/seats/a.json.ts`: `npx statosphere guide pages`.
