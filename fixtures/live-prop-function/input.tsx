function Called({ value, mark = "" }: { value: string; mark?: string }) {
  function label() {
    return `${value.toUpperCase()}${mark}`;
  }
  const title = () => label().trim();
  return <p title={title()}>{label()}</p>;
}

function Rest({ mark, ...rest }: { value: string; mark: string }) {
  const label = () => rest.value.toUpperCase();
  return <p class={mark}>{label()}</p>;
}

export default function Page() {
  let value = $state("a");
  return (
    <main>
      <button type="button" onClick={() => (value += "b")}>
        More
      </button>
      <Called value={value} mark="!" />
      <Rest value={value} mark="m" />
    </main>
  );
}
