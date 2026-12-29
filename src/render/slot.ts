import type { Html } from "./html.ts";

interface SlotProps {
  // The element, a function that makes it, or a prop that holds either.
  of: unknown;
  [attribute: string]: unknown;
}

export function Slot(_props: SlotProps): Html {
  throw new Error("<Slot> is compiled away; it cannot be called as a function.");
}
