import { Board } from "../components/lists/board";

export default function Lists() {
  return (
    <>
      <h1>Lists</h1>
      <Board start={["a", "b", "c", "d"]} />
    </>
  );
}
