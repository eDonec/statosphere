export function Failing() {
  let count = $state(0);
  const fail = () => {
    count += 1;
    throw new Error("expected failure");
  };
  return (
    <section class="failing">
      <button type="button" onClick={() => fail()}>Fail</button>
      <button type="button" onClick={() => (count += 10)}>Add</button>
      <output>{count}</output>
    </section>
  );
}
