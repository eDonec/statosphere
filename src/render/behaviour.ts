import { type RenderContext, stateOf } from "./context.ts";
import { behaviourAttributes, serialiseAll } from "./serialize.ts";
import { Refusal } from "./refusal.ts";

export class BehaviourReference {
  readonly id: string;
  readonly file: string;
  readonly given: readonly unknown[];
  // The `<Slot>` that gives it to a component, which has to put it on an element.
  readonly from: string | undefined;
  // Its values come when the component starts, which has this strategy.
  readonly late: { load: string | undefined; mark: string } | undefined;
  placed = false;

  constructor(id: string, file: string, given: readonly unknown[] = [], from?: string, late?: { load: string | undefined; mark: string }) {
    this.from = from;
    this.late = late;
    this.id = id;
    this.file = file;
    this.given = given;
  }

  with(props: unknown, load?: string, given = true, mark = ""): BehaviourReference {
    return new BehaviourReference(this.id, this.file, [props], undefined, given ? undefined : { load, mark });
  }
}

export function $use(ctx: RenderContext, value: unknown, file: string, start: number, position: string, load?: string, onRoot?: boolean): string {
  if (!(value instanceof BehaviourReference)) {
    const given = value === null ? "null" : typeof value;
    throw new Refusal(
      `${file}:${position}: The value of \`use\` is ${given}, not a behaviour. It takes the default import of a \`.client.ts\` file, or that import's \`with(props)\`.`,
    );
  }
  value.placed = true;
  stateOf(ctx).used(value.file);
  const { id, given, late } = value;
  const json = given.length === 0 ? undefined : serialiseAll(ctx, given, file, [start])?.slice(1, -1);
  if (late === undefined) return behaviourAttributes(ctx, id, json, load, file, start, onRoot);
  const own = load === "eager" ? undefined : load;
  return behaviourAttributes(ctx, id, json, onRoot === true ? (late.load ?? own) : own, file, start, onRoot) + late.mark;
}
