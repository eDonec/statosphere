export function Search() {
  let query = $state<string>("");
  return <input value={query} onInput={(e) => (query = e.currentTarget.value)} />;
}
