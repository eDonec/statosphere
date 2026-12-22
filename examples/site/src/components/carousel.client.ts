import "./carousel.css";

export default (root: HTMLElement, props: { interval: number }) => {
  const list = root.querySelector("ul")!;
  const stop = new AbortController();
  const move = (step: number) => {
    const count = list.children.length;
    const shown = Math.round(list.scrollLeft / list.clientWidth);
    list.scrollLeft = ((shown + step + count) % count) * list.clientWidth;
  };
  const timer = setInterval(() => {
    if (!root.matches(":hover, :focus-within")) move(1);
  }, props.interval);
  root.querySelector(".previous")!.addEventListener("click", () => move(-1), { signal: stop.signal });
  root.querySelector(".next")!.addEventListener("click", () => move(1), { signal: stop.signal });
  return () => {
    clearInterval(timer);
    stop.abort();
  };
};
