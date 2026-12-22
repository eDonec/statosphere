import { Head } from "statosphere";
import { AmbientVideo } from "../components/ambient-video";
import carousel from "../components/carousel.client";
import poster from "../components/clip.png";
import clip from "../components/clip.webm";
import { Signup } from "../components/signup";

const interval = 6000;

function Slides() {
  return (
    <>
      <ul tabindex="0" aria-label="Slides">
        <li>The list is complete in the HTML.</li>
        <li>It scrolls sideways with no script.</li>
        <li>The script adds the buttons and the timer.</li>
      </ul>
      <button type="button" class="previous">Previous</button>
      <button type="button" class="next">Next</button>
    </>
  );
}

function EagerMedia() {
  return (
    <section class="media" id="eager">
      <h2>Eager</h2>
      <p>Attached as soon as the page is parsed.</p>
      <AmbientVideo src={clip} poster={poster} label="Pause the eager video" />
      <div class="carousel" use={carousel.with({ interval })}><Slides /></div>
      <Signup />
    </section>
  );
}

function IdleMedia() {
  return (
    <section class="media" id="idle">
      <h2>Idle</h2>
      <p>Attached when the browser has nothing else to do.</p>
      <AmbientVideo load="idle" src={clip} poster={poster} label="Pause the idle video" />
      <div class="carousel" use={carousel.with({ interval })} load="idle"><Slides /></div>
      <Signup load="idle" />
    </section>
  );
}

function InteractMedia() {
  return (
    <section class="media" id="interact">
      <h2>Interact</h2>
      <p>Attached when the pointer or the focus first enters it.</p>
      <AmbientVideo load="interact" src={clip} poster={poster} label="Pause the interact video" />
      <div class="carousel" use={carousel.with({ interval })} load="interact"><Slides /></div>
      <Signup load="interact" />
    </section>
  );
}

function WideMedia() {
  return (
    <section class="media" id="wide">
      <h2>Media query</h2>
      <p>Attached when the window is first at least 600 pixels wide.</p>
      <AmbientVideo load={{ media: "(min-width: 600px)" }} src={clip} poster={poster} label="Pause the wide video" />
      <div class="carousel" use={carousel.with({ interval })} load={{ media: "(min-width: 600px)" }}><Slides /></div>
      <Signup load={{ media: "(min-width: 600px)" }} />
    </section>
  );
}

function VisibleMedia() {
  return (
    <section class="media" id="visible">
      <h2>Visible</h2>
      <p>Attached when it is about to scroll into view.</p>
      <AmbientVideo load="visible" src={clip} poster={poster} label="Pause the visible video" />
      <div class="carousel" use={carousel.with({ interval })} load="visible"><Slides /></div>
      <Signup load="visible" />
    </section>
  );
}

export default function Media() {
  return (
    <main>
      <Head>
        <title>Load strategies</title>
      </Head>
      <h1>Load strategies</h1>
      <p>Two components and one hand-written behaviour, each under every load strategy. Each form asks for an email address.</p>
      <EagerMedia />
      <IdleMedia />
      <InteractMedia />
      <WideMedia />
      <VisibleMedia />
    </main>
  );
}
