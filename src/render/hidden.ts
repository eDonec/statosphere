import { RenderProblem } from "./context.ts";
import { add, type Part, write } from "./html.ts";
import { Refusal } from "./refusal.ts";

class HiddenPartError extends Error {}

export function hiddenError(error: unknown, what: string, advice: string): unknown {
  if (error instanceof HiddenPartError || error instanceof RenderProblem) return error;
  const reason = error instanceof Error ? error.message : String(error);
  const found = new HiddenPartError(`${what} could not be rendered: ${reason.replace(/\.$/, "")}.${error instanceof Refusal ? "" : ` ${advice}`}`, { cause: error });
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
