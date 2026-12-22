import { report } from "./report.ts";

export function Picture({ src }: { src: string }) {
  let status = $state("waiting");

  function failed(e: Event) {
    report(`${e.type} ${e.target === e.currentTarget}`);
    status = "broken";
  }

  $effect(() => {
    report(`effect ${status}`);
  });

  return (
    <figure class="picture">
      <img src={src} alt="" title="photo" onLoad={(e) => { report(`${e.type} ${e.target === e.currentTarget} ${e.currentTarget.title}`); status = "loaded"; }} onError={failed} />
      <output>{status}</output>
    </figure>
  );
}

export function Thumbs({ names }: { names: string[] }) {
  let ready = $state(0);

  return (
    <div class="thumbs">
      {names.map((name, i) => <img src={`/${name}.png`} alt="" onLoad={() => { report(`${name} ${i}`); ready += 1; }} />)}
      <output>{ready}</output>
    </div>
  );
}

export function Clip() {
  let length = $state(0);
  const playable = () => report("playable");

  return (
    <div class="clip">
      <video onLoadedMetadata={(e) => (length = e.currentTarget.readyState)} onLoadedData={function () { report(this.tagName); }} onCanPlay={playable} />
      <output>{length}</output>
    </div>
  );
}

export function Zoom() {
  let scale = $state(1);

  return (
    <div class="zoom">
      <p onWheel={(e) => (scale += e.deltaY)}>{scale}</p>
      <button onTouchStart={() => (scale = 1)}>One</button>
      <button onTouchStart={() => (scale = 2)}>Two</button>
    </div>
  );
}

export function Pads() {
  let last = $state("none");

  function hold(e: TouchEvent) {
    e.preventDefault();
    last = "hold";
  }

  return (
    <div class="pads">
      <button onWheel={(e) => { e.preventDefault(); last = "held"; }}>Held</button>
      <button onWheel={() => (last = "free")}>Free</button>
      <button onTouchStart={hold}>Hold</button>
      <button onTouchMoveCapture={() => (last = "move")}>Move</button>
      <button onScroll={() => (last = "scroll")}>Scroll</button>
      <output>{last}</output>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Picture src="/photo.png" />
      <Thumbs names={["a", "b"]} />
      <Clip />
      <Zoom />
      <Pads />
    </main>
  );
}
