import carousel from "./carousel.client.ts";

export function Slides() {
  let slide = $state(0);
  return <div><button onClick={() => (slide += 1)}>{slide}</button><div use={carousel}>Slides</div></div>;
}
