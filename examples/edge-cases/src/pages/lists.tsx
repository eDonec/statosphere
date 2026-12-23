import { Board } from "../components/lists/board";
import { Directory } from "../components/lists/directory";
import { Folder } from "../components/lists/folder";

const people = ["Zoe", "Adam", "Mia", "Ben"].map((name, id) => ({ id, name }));
const leaf = (name: string) => ({ name, entries: [] });
const tree = { name: "root", entries: [{ name: "a", entries: [leaf("a1"), leaf("a2")] }, { name: "b", entries: [leaf("b1"), leaf("b2")] }] };

export default function Lists() {
  return (
    <>
      <h1>Lists</h1>
      <Board start={["a", "b", "c", "d"]} />
      <Directory people={people} />
      <ul class="tree"><Folder entry={tree} /></ul>
    </>
  );
}
