export function Derived({ max }: { max: number }) {
  let a = $state(1);
  let b = $state(2);
  let c = $state("x");
  const sum = $derived(a + b);
  const left = $derived(max - a);
  const unused = $derived(b * 100);
  const { first, size } = $derived({ first: c.slice(0, 1), size: c.length });
  const suffix = "!", shout = () => c.toUpperCase() + suffix;

  return (
    <div class="derived">
      <output>{sum}</output>
      <span>{`${sum} ${c}`}</span>
      <p>{left}</p>
      <i title={first}>{size}</i>
      <em>{shout()}</em>
      <button onClick={() => (a += 1)}>a</button>
      <button onClick={() => { b += 1; c = `${c}${sum}`; }}>b</button>
    </div>
  );
}

export default function Page() {
  return <Derived max={10} />;
}
