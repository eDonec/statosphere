interface Problem { message: string }

export function Loader() {
  let step = $state(0);
  let error = $state<Problem | null>(null);
  let tries = $state(0);
  const again = $ref<HTMLButtonElement>();

  return (
    <section class="loader">
      <button onClick={() => (step = 1)}>Load</button>
      <button onClick={() => { step = 2; error = { message: "Offline" }; }}>Fail</button>
      <button onClick={() => (error = null)}>Clear</button>
      <button onClick={() => again.click()}>Again</button>
      {step === 0 ? <p class="idle">Idle after {tries}</p> : error ? (
        <div class="failed">
          <b title={error.message}>{error.message}</b>
          <input name="note" />
          <button ref={again} onClick={() => { tries += 1; step = 0; }}>Retry</button>
        </div>
      ) : <p class="done">Loaded</p>}
      <output>{tries}</output>
    </section>
  );
}

export function Nested() {
  let open = $state(true);
  let more = $state(false);
  let n = $state(0);

  return (
    <section class="nested">
      <button onClick={() => (open = !open)}>Open</button>
      <button onClick={() => (more = !more)}>More</button>
      <button onClick={() => (n += 1)}>Add</button>
      {open && (
        <div class={["outer", more && "wide"]} style={{ color: "red", "--n": n }}>
          <i>{n}</i>
          {more ? <b hidden={n > 5}>{n}</b> : null}
        </div>
      )}
    </section>
  );
}

function Card({ title, children }: { title: string; children?: unknown }) {
  return <article class="card"><h2>{title}</h2>{children}</article>;
}

export function Saved({ start }: { start: boolean }) {
  let saved = $state(start);

  return (
    <section class="saved">
      <button onClick={() => (saved = !saved)}>Toggle</button>
      {saved ? <Card title="Saved" /> : <p class={saved ? "" : "unsaved"}>Not saved</p>}
      {!saved && <em>Save it</em>}
      {saved ? null : <label><input type="radio" name="keep" checked />Keep</label>}
    </section>
  );
}

export function Rows({ rows }: { rows: { id: string; label: string }[] }) {
  let picked = $state("");

  return (
    <ul class="rows">
      {rows.map((row, i) => (
        <li>
          <button onClick={() => (picked = picked === row.id ? "" : row.id)}>{row.label}</button>
          {picked === row.id ? <strong title={`${i}: ${picked}`}>{row.label}</strong> : <small>{i}</small>}
        </li>
      ))}
    </ul>
  );
}

export function Cards({ twice }: { twice: boolean }) {
  let open = $state(false);
  let n = $state(0);
  const close = $ref<HTMLButtonElement>();

  return (
    <section class="cards">
      <button onClick={() => (open = true)}>Open</button>
      <button onClick={() => close.click()}>Close</button>
      <Card title="Card">
        {open && <p><button ref={close} onFocus={() => (n += 1)} onClick={() => (open = false)}>x</button><i>{n}</i></p>}
      </Card>
      {twice && <div>{open ? <b>{n}</b> : <u>shut</u>}</div>}
    </section>
  );
}

export function Rename() {
  let editing = $state(true);
  let saves = $state(0);

  return (
    <section class="rename">
      {editing && <input aria-label="Title" onBlur={() => { saves += 1; editing = saves < 2; }} onKeyDown={() => (editing = false)} />}
      <output>{saves}</output>
    </section>
  );
}

export function Picks({ rows }: { rows: { id: string }[] }) {
  let picked = $state("b");
  let open = $state(false);
  let n = $state(0);

  return (
    <section class="picks">
      <button onClick={() => (open = !open)}>Open</button>
      <button onClick={() => (n += 1)}>Add</button>
      <ol>{rows.map((row) => picked === row.id ? <li class="on">{row.id}{n}</li> : <li><button onClick={() => (picked = row.id)}>{row.id}</button></li>)}</ol>
      <ul>
        {rows.map((row, i) => {
          return open && (n > i ? <li title={`${n} over ${i}`}>{row.id}</li> : <Card title={row.id} />);
        })}
      </ul>
      {n > 1 ? <b>many</b> : open && <i>{n}</i>}
    </section>
  );
}

export function Draft() {
  let editing = $state(true);
  let saves = $state(0);

  return (
    <section class="draft">
      {editing ? <input aria-label="Draft" onBlur={async () => { editing = false; saves += 1; await Promise.resolve(); saves += 1; }} onKeyDown={() => (editing = false)} /> : <span>done</span>}
      <output>{saves}</output>
    </section>
  );
}

export function Leave() {
  let editing = $state(true);
  let left = $state(0);
  const leave = $ref<HTMLButtonElement>();

  return (
    <section class="leave">
      {editing ? <input aria-label="Note" onBlur={() => leave.click()} onKeyDown={() => (editing = false)} /> : <em>gone</em>}
      <button ref={leave} onClick={() => { left += 1; editing = false; }}>Leave</button>
      <output>{left}</output>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Loader />
      <Nested />
      <Saved start={true} />
      <Saved start={false} />
      <Rows rows={[{ id: "a", label: "A" }, { id: "b", label: "B" }]} />
      <Cards twice={true} />
      <Rename />
      <Picks rows={[{ id: "a" }, { id: "b" }]} />
      <Draft />
      <Leave />
    </main>
  );
}
