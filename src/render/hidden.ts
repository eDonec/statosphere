import { guideCommand } from "../compiler/diagnostics/print.ts";
import ss2080 from "../compiler/diagnostics/ss2080.ts";
import { RenderProblem } from "./context.ts";
import { add, type Part, write } from "./html.ts";
import { Refusal } from "./refusal.ts";

class HiddenPartError extends Error {}

export function hiddenError(error: unknown, place: string, what: string, isRow = false): unknown {
  if (error instanceof HiddenPartError || error instanceof RenderProblem) return error;
  const reason = (error instanceof Error ? error.message : String(error)).replace(/\.$/, "");
  const args = [what, reason, isRow] as const;
  const found = new HiddenPartError(error instanceof Refusal ? `${place}: ${ss2080.message(...args)}` : `${ss2080.code}  ${place}\n${ss2080.message(...args)} ${ss2080.fix(...args)} See \`${guideCommand(ss2080.code)}\`.`, { cause: error });
  const frames = error instanceof Error ? /\n {4}at [\s\S]*$/.exec(error.stack ?? "")?.[0] : undefined;
  if (frames !== undefined) found.stack = `Error: ${found.message}${frames}`;
  return found;
}

export function guarded(make: () => Part, fail: (error: unknown) => never): Part {
  const attempt = <T extends Part>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      return fail(error);
    }
  };
  const part = attempt(make);
  if (typeof part === "string") return part;
  return (ctx, out) => {
    const text = attempt(() => write(part, ctx));
    add(typeof text === "string" ? text : text.catch(fail), ctx, out);
  };
}
