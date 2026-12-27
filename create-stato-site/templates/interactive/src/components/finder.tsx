import "./finder.css";

export interface Entry {
  title: string;
  text: string;
  href: string;
}

export function Finder({ label, entries }: { label: string; entries: Entry[] }) {
  let query = $state("");
  const shown = $derived(entries.filter((entry) => entry.title.toLowerCase().includes(query.trim().toLowerCase())));

  return (
    <div class="finder">
      <p class="finder-bar">
        <label class="label">
          {label}
          <input class="input" type="search" value={query} onInput={(event) => (query = event.currentTarget.value)} />
        </label>
        <output class="live">{shown.length} of {entries.length}</output>
      </p>
      <ul class="rows">
        {shown.map((entry) => (
          <li class="row" key={entry.href}>
            <a class="row-link" href={entry.href}>{entry.title}</a>
            <span class="muted">{entry.text}</span>
          </li>
        ))}
      </ul>
      <p class="muted" hidden={shown.length > 0}>Nothing has that name.</p>
    </div>
  );
}
