import type { ModuleModel } from "../../src/compiler/analyse/model.ts";

// The first values that a script reads by a number under which the server writes another value, or none, as "<component>: <name>".
export function strayValues({ components }: Pick<ModuleModel, "components">): string[] {
  return components.filter(({ live }) => live).flatMap(({ name, captures, states, takes, channels }) => {
    const slots = captures.filter(({ scope }) => scope === "instance");
    const holders = [
      ...states.map((state) => ({ name: state.name, slot: state.capture, at: state.initialiser as { start: number; end: number } | undefined })),
      ...takes.map(({ prop, reads, capture }) => ({ name: prop, slot: capture, at: reads[0]?.range })),
      ...channels.map((channel) => ({ name: channel.name, slot: channel.capture, at: undefined })),
    ].filter(({ slot }) => slot !== undefined);
    const stray = holders.filter(({ slot, at }) => {
      const found = slots.filter((capture) => capture.slot === slot);
      const isShared = holders.filter((other) => other.slot === slot).length > 1;
      return found.length !== 1 || isShared || (at !== undefined && (found[0]?.expression.start !== at.start || found[0].expression.end !== at.end));
    });
    const isGapped = slots.map(({ slot }) => slot).sort((a, b) => a - b).some((slot, index) => slot !== index);
    return [...stray.map((holder) => `${name}: ${holder.name}`), ...(isGapped ? [`${name}: a number is left out`] : [])];
  });
}
