type Form = { (): unknown; (root: Element, link: object): unknown };
type Root = HTMLElement & { $left?: string[] | undefined };

// Runs the form whose instance is the next on the element, from the outside in.
export const turn = (root: Root, forms: readonly Form[], link: object): unknown => {
  const before = root.$left;
  const left = before ?? `${root.dataset.c} ${root.dataset.b}`.split(" ");
  for (const [index, id] of left.entries()) {
    const form = forms.find((one) => one() === id);
    if (form) {
      root.$left = left.slice(index + 1);
      const end = form(root, link);
      root.$left = before;
      return end;
    }
  }
};
