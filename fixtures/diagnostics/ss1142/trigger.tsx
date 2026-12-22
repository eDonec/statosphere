export function Search() {
  let query = $state<string | null>(null);
  return <input value={query} onInput={(e) => (query = e.currentTarget.value)} />;
}
