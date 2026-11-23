import { Head } from "statosphere";

export function Counter({ start }: { start: number }) {
  let count = $state(0);
  return (
    <div>
      <Head>
        <title>{start}</title>
      </Head>
      <button onClick={() => (count += 1)}>+</button>
    </div>
  );
}
