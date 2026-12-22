import carousel from "./carousel.client.ts";

export function Slides() {
  let slide = $state(0);
  return <div use={carousel}><button onClick={() => (slide += 1)}>{slide}</button></div>;
}
