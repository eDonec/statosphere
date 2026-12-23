import { Echo } from "../components/markup/echo";
import { Sample } from "../components/markup/sample";
import { hostile } from "../lib/hostile";

export default function Markup() {
  return (
    <>
      <h1>Markup</h1>
      {hostile.map((sample) => (
        <Sample name={sample.name} text={sample.text} />
      ))}
      <Echo samples={hostile} note={hostile.map(({ text }) => text).join("|")} />
    </>
  );
}
