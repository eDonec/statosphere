export const pause = (root: Element, run: (on: boolean) => void, top: Node = root.getRootNode()): MutationObserver => {
  let on = top.contains(root);
  const watch = new MutationObserver(() => {
    if (on === top.contains(root)) return;
    on = !on;
    run(on);
  });
  watch.observe(top, { childList: true, subtree: true });
  return watch;
};
