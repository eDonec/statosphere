import { liveComponents, refuseLater, type Work } from "./index.ts";

export function planFlush(work: Work): void {
  for (const component of liveComponents(work)) {
    const { bindings } = component;
    if (bindings.length === 0) {
      component.flush = { blocks: [] };
      continue;
    }
    const masks = new Set(bindings.map((binding) => binding.mask));
    if (masks.size > 1) {
      const found = [...component.syntax.bindingFor.values()][0];
      refuseLater(work, found?.expression ?? component.fn, "Bindings that read different state, which need a dirty mask,");
    }
    component.flush = { blocks: [{ mask: undefined, bindings: bindings.map((_, index) => index) }] };
  }
}
