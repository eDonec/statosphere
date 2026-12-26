export default (link: HTMLAnchorElement, { copied }: { copied: string }) => {
  link.addEventListener("click", () => {
    link.textContent = copied;
  });
};
