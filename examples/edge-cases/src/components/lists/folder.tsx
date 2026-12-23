export interface Entry {
  name: string;
  entries: Entry[];
}

export function Folder({ entry }: { entry: Entry }) {
  let down = $state(false);
  return (
    <li class={{ folder: true, down }}>
      <button type="button" onClick={() => (down = !down)}>{entry.name}</button>
      <ul>
        {entry.entries
          .toSorted((a, b) => (down ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)))
          .map((inner) => <Folder key={inner.name} entry={inner} />)}
      </ul>
    </li>
  );
}
