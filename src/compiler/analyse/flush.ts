import { liveComponents, type Work } from "./index.ts";

export function planFlush(work: Work): void {
  for (const component of liveComponents(work)) {
    const { bindings } = component;
    const masks = new Set(bindings.map((binding) => binding.mask));
    if (masks.size <= 1 && component.effects.every((effect) => effect.mask === 0)) {
      component.flush = { blocks: bindings.length === 0 ? [] : [{ mask: undefined, bindings: bindings.map((_, index) => index) }] };
      continue;
    }
    const blocks: { mask: number; bindings: number[] }[] = [];
    bindings.forEach((binding, index) => {
      const last = blocks.at(-1);
      if (last !== undefined && last.mask === binding.mask) last.bindings.push(index);
      else blocks.push({ mask: binding.mask, bindings: [index] });
    });
    component.flush = { blocks };
  }
}
