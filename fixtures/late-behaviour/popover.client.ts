export default function popover(root: HTMLElement, props: { open: boolean; side: string }): void {
  root.dataset.side = props.open ? props.side : "";
}
