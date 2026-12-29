function shout(text: string): string;
function shout(count: number): string;
function shout(value: string | number): string {
  return `${value}!`;
}

export default function Page() {
  let text = $state("a");
  function change(next: string): void;
  function change(count: number): void;
  function change(value: string | number) {
    text = shout(String(value));
  }
  return (
    <main>
      <button type="button" onClick={() => change(2)}>
        {shout(text)}
      </button>
    </main>
  );
}
