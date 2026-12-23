import { Failing } from "../components/events/failing";
import { Nested } from "../components/events/nested";

export default function Events() {
  return (
    <>
      <h1>Events</h1>
      <Nested />
      <Failing />
    </>
  );
}
