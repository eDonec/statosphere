import type { ComponentModel, Wait } from "../analyse/model.ts";
import type { Rewrite } from "./attach.ts";
import { needsFlush } from "./flush.ts";

function becomesBlock(component: ComponentModel, { body, block }: Wait): boolean {
  return block || (needsFlush(component) && component.runs.some((run) => run.guarded && run.body.start === body.start && run.body.end === body.end));
}

function bodyRewrite(component: ComponentModel, wait: Wait): Rewrite {
  const { body } = wait;
  const block = becomesBlock(component, wait);
  return {
    ...body,
    write(out, copy) {
      out.insert(`{ const $run = $me.enter(); try ${block ? "" : "{ return "}`, body.start);
      copy(body);
      out.insert(`${block ? "" : "; }"} finally { $run.leave(); } }`);
    },
  };
}

// In dev, the code after an `await` runs as the instance again, and what runs while it waits does not.
export function waitRewrites(component: ComponentModel): Rewrite[] {
  if (!component.dev) return [];
  return component.waits.map((wait) => bodyRewrite(component, wait));
}

export function awaitRewrites(component: ComponentModel): Rewrite[] {
  if (!component.dev) return [];
  return component.waits.flatMap((wait) => [
    ...wait.awaits.flatMap(({ range, operand }): Rewrite[] => [
      {
        ...range,
        write(out, copy) {
          out.insert("$run.back(", range.start);
          copy(range);
          out.insert(")");
        },
      },
      {
        ...operand,
        write(out, copy) {
          out.insert("$run.leave(", operand.start);
          copy(operand);
          out.insert(")");
        },
      },
    ]),
    ...wait.resumes.map((brace): Rewrite => ({ ...brace, write: (out) => out.insert("{ $run.back();", brace.start) })),
  ]);
}
