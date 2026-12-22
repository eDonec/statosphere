function Note({ note }: { note: { title: string; text: string } }) {
  let shown = $state("");
  return <button type="button" onClick={() => (shown = note.title)}>{shown}</button>;
}

export function People() {
  return <Note note={{ title: "Terms", text: "All of the terms. ".repeat(600) }} />;
}
