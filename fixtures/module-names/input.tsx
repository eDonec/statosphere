import { undo } from "./actions.ts";

function show(this: unknown, event: Event) {
  document.title = event.type;
}

interface Album {
  name: string;
  pictures: { file: string; text: string }[];
}

export function Bar() {
  return (
    <div>
      <button type="button" onClick={undo}>Undo</button>
      <button type="button" onClick={show}>Show</button>
    </div>
  );
}

export function Slides({ titles, album }: { titles: string[]; album: Album }) {
  let at = $state(0);
  return (
    <p>
      <button type="button" onClick={() => (at += 1)}>{titles[at]}</button>
      <i>{album.pictures[at]?.text}</i>
      <b>{titles[0]}</b>
    </p>
  );
}

export function Rows({ albums }: { albums: Album[] }) {
  let at = $state(0);
  return <ul>{albums.map((album) => <li key={album.name}><button type="button" onClick={() => (at += 1)}>{album.pictures[at]?.file}</button></li>)}</ul>;
}

export default function Page() {
  const album = { name: "Kiln", pictures: [{ file: "a.jpg", text: "One" }, { file: "b.jpg", text: "Two" }] };
  return (
    <main>
      <Bar />
      <Slides titles={["First", "Second"]} album={album} />
      <Rows albums={[album]} />
    </main>
  );
}
