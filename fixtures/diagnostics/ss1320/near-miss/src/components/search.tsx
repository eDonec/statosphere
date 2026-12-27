import { Results } from "./results.tsx";

export function Search() {
  let term = $state("");
  return (
    <form>
      <input name="term" onInput={({ currentTarget }) => (term = currentTarget.value)} />
      <Results><b>{term}</b></Results>
    </form>
  );
}
