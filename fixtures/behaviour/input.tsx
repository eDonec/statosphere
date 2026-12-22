import carousel from "./carousel.client.ts";

export function Beep() {
  let beeps = $state(0);
  return (
    <div class="beep">
      <button onClick={() => (beeps += 1)}>{beeps}</button>
      <ul use={carousel.with({ interval: 500, label: "a & b" })} load="interact">
        <li>One</li>
      </ul>
    </div>
  );
}

function Slides({ interval }: { interval: number }) {
  return (
    <section use={carousel.with({ interval, label: "slides" })} class="slides" load="visible">
      <p>One</p>
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <div use={carousel}>Plain</div>
      <Slides interval={4000} />
      <Beep load="idle" />
    </main>
  );
}
