export function Search() {
  let query = $state("");

  return (
    <form>
      <input type="search" value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <output>{query}</output>
    </form>
  );
}

export function Order({ plans, extras }: { plans: string[]; extras: string[] }) {
  let size = $state("m");
  let count = $state(1);
  let gift = $state(true);
  let note = $state("\nSecond line");
  let plan = $state("free");
  let extra = $state("");
  let max = $state(9);
  $effect(() => {
    document.title = `${count} x ${size}`;
  });

  return (
    <form>
      <select value={size} onChange={(e) => (size = e.currentTarget.value)}>
        <option value="s">Small</option>
        <option value="m">Medium</option>
      </select>
      <input type="number" value={count} max={max} onInput={(e) => (count = +e.currentTarget.value)} />
      <input type="checkbox" checked={gift} onChange={(e) => (gift = e.currentTarget.checked)} />
      {gift && <textarea value={note} onInput={(e) => (note = e.currentTarget.value)} />}
      {plans.map((name) => (
        <label>
          <input type="radio" name="plan" value={name} checked={plan === name} onChange={() => (plan = name)} />
          {name}
        </label>
      ))}
      <select value="b">
        {extras.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <input value={extra} />
      <input value={extra} />
      <button type="reset" onClick={() => { extra = ""; max = 5; }}>Reset</button>
      <input type="hidden" value={plan} />
    </form>
  );
}

export default function Page() {
  return (
    <main>
      <Search />
      <Order plans={["free", "pro"]} extras={["a", "b"]} />
      <textarea value="a < b" />
    </main>
  );
}
