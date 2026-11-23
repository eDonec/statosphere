import { Head } from "statosphere";

export function Counter() {
  let count = $state(0);
  return (
    <div>
      <Head>
        <title>{count}</title>
      </Head>
      <button onClick={() => (count += 1)}>+</button>
    </div>
  );
}
