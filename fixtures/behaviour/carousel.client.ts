document.title = "This code never runs at build time";

export default (root: HTMLElement, props?: { interval: number; label: string }) => {
  const timer = setInterval(() => root.scrollBy(1, 0), props?.interval ?? 1000);
  return () => clearInterval(timer);
};
