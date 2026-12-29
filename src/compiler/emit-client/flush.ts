import { sideOf } from "../analyse/branches.ts";
import type { Assignment, Binding, ClientList, ComponentModel, FlushBlock, Range, Run, StateVariable, Wait } from "../analyse/model.ts";
import { isWithin } from "../analyse/index.ts";
import { sendsOf } from "../analyse/shared.ts";
import type { Splice } from "../splice.ts";
import { copyCode, elementOf, indent, lookupName, type Rewrite, readsLoop, writeDrops, writeLoopLocals } from "./attach.ts";
import { bindingStatement } from "./bindings.ts";
import { copiesAround, copiesIn, sharedLoop, sideTest, writeConditionalBlock } from "./branches.ts";
import { hasControls } from "./controls.ts";
import { effectMask, hasEffectsInFlush, isReentrant, writeEffects } from "./effects.ts";
import { keptStates } from "./resource.ts";
import { fieldRead, holdsInstances, keepsSends, liveReads, pulls, sends, sharedReads, writeSeen, writeSends, writeTold } from "./shared.ts";
import { sharedText, writeClientList, writeProjection } from "./lists.ts";

const valueSlot = "\u0000";

export function needsFlush(component: ComponentModel): boolean {
  const updates = component.dev || component.bindings.length > 0 || component.conditionals.length > 0 || component.projections.length > 0 || component.lists.length > 0 || component.effects.some((effect) => effect.mask !== 0);
  return sends(component) || (updates && (component.assignments.length > 0 || component.starts.length > 0 || component.resources.length > 0 || hasControls(component) || liveReads(component) || sharedReads(component).length > 0 || holdsInstances(component) || component.channels.some(({ kind }) => kind === "provider")));
}

export function hasDirty(component: ComponentModel): boolean {
  return needsFlush(component) && component.flush.blocks.some((block) => block.mask !== undefined) || hasEffectsInFlush(component);
}

export function passesValue(component: ComponentModel): boolean {
  return component.runs.some((run) => run.value || run.awaits.length > 0) || component.clientFunctions.some(({ wrapper }) => wrapper?.value === true && !wrapper.guarded);
}

export function writeValue(out: Splice, component: ComponentModel, source: string, binding: Binding): void {
  const { target, mix } = binding;
  if (mix !== undefined) {
    out.insert(mix.join === undefined ? `(${mix.own} ?? ` : `[${mix.join === ";" ? "" : `${mix.own}, `}`);
    if (mix.value === undefined) {
      const isBare = binding.held !== undefined || mix.join !== undefined;
      if (!isBare) out.insert("(");
      writeValue(out, component, source, { ...binding, mix: undefined });
      if (!isBare) out.insert(")");
    }
    else out.insert(mix.value);
    out.insert(mix.join === undefined ? ")" : `${mix.join === ";" ? `, ${mix.own}` : ""}].filter(Boolean).join(${JSON.stringify(mix.join)})`);
    return;
  }
  if (binding.held !== undefined) {
    out.insert(binding.held.local);
    return;
  }
  if (binding.words?.style === true) {
    // An element of its own takes the properties, so a value can end none of them.
    out.insert("(($i) => { ");
    for (const { name = "", value } of binding.words.entries) {
      const [before = "", ...after] = bindingStatement({ kind: "style", form: "literal", property: name }, "general", true, "$i", valueSlot, false).split(valueSlot);
      out.insert(before);
      for (const part of after) {
        copyCode(out, component, source, value);
        out.insert(part);
      }
      out.insert(after.at(-1)?.endsWith("}") === true ? " " : "; ");
    }
    out.insert("return $i.style.cssText; })(new Image())");
    return;
  }
  if (target.kind === "style" && target.form === "ordered") {
    target.entries.forEach((entry, at) => {
      out.insert(`${at === 0 ? "{" : ","} ${JSON.stringify(entry.property)}: `);
      copyCode(out, component, source, entry.value);
    });
    out.insert(" }");
    return;
  }
  const entries = binding.words?.entries ?? (target.kind === "class" && target.form === "literal" ? target.entries : undefined);
  if (entries === undefined) {
    copyCode(out, component, source, binding.expression);
    return;
  }
  out.insert("[");
  entries.forEach((entry, at) => {
    if (at > 0) out.insert(", ");
    if (entry.name === undefined) {
      copyCode(out, component, source, entry.value);
      return;
    }
    out.insert("(");
    copyCode(out, component, source, entry.value);
    out.insert(`) && ${JSON.stringify(entry.name)}`);
  });
  out.insert('].filter(Boolean).join(" ")');
}

// A child skips what is the same as before, so a function that may answer otherwise is given as a new one.
export function writeHanded(out: Splice, component: ComponentModel, source: string, { target, expression }: Binding): void {
  const isAgain = (target.kind === "pass" || target.kind === "part") && target.again === true;
  const isPlain = isAgain && component.takes.some(({ capture, reads }) => capture === undefined && reads.some(({ range }) => range.start === expression.start && range.end === expression.end));
  if (isAgain && !isPlain) out.insert("(($given) => $given?.bind?.() ?? $given)(");
  copyCode(out, component, source, expression);
  if (isAgain) out.insert(isPlain ? "?.bind()" : ")");
}

export function writePush(out: Splice, component: ComponentModel, source: string, group: readonly Binding[], el: string, depth: string): void {
  const slots = new Map(group.flatMap((binding) => (binding.target.kind === "pass" ? [[binding.target.slot, { binding, text: binding.target.text }] as const] : [])));
  const hidden = group.reduce<number>((all, { target }) => Math.max(all, target.kind === "pass" ? (target.hidden ?? -1) : -1), -1);
  out.insert(`${depth}$push(${el}, [`);
  for (let slot = 0; slot <= Math.max(hidden, ...slots.keys()); slot += 1) {
    if (slot > 0) out.insert(", ");
    const given = slots.get(slot);
    if (slot === hidden) out.insert(`${el}.hidden`);
    else if (given === undefined) out.insert("void 0");
    else if (given.text !== undefined) out.insert(given.text);
    else {
      const { target, shape, words } = given.binding;
      const mayLack = target.kind === "pass" && target.own === true && shape === "general" && words === undefined;
      if (mayLack) out.insert("(");
      if (target.kind === "pass" && target.again === true) writeHanded(out, component, source, given.binding);
      else writeValue(out, component, source, given.binding);
      if (mayLack) out.insert(") ?? null");
    }
  }
  out.insert("]);\n");
}

function isHtml(component: ComponentModel, { element }: Binding): boolean {
  return element === -1 ? component.rootHtml : (elementOf(component, element)?.html ?? true);
}

function isName(component: ComponentModel, source: string, { expression, held, mix }: Binding): boolean {
  return mix === undefined && held !== undefined || (/^[\w$]+$/.test(source.slice(expression.start, expression.end)) && !component.derived.some(({ reads }) => reads.some(({ range }) => isWithin(expression, range))));
}

// Chromium gives an element a new style when `hidden` is set to what it is, so where one change writes it on many, it is toggled.
function hiddenOfMany(component: ComponentModel, { element, target, shape, mask }: Binding): boolean {
  if (target.kind !== "property" || target.name !== "hidden" || shape !== "boolean") return false;
  return elementOf(component, element)?.count === "many" || component.states.some(({ origin, bit }) => origin === "context" && (mask & (1 << bit)) !== 0);
}

export function writeStatement(out: Splice, component: ComponentModel, source: string, binding: Binding, el: string, depth: string, html = isHtml(component, binding)): void {
  const statement = sharedText(component, binding, el, valueSlot) ?? (hiddenOfMany(component, binding) ? `${el}.toggleAttribute("hidden", !!(${valueSlot}))` : bindingStatement(binding.target, binding.shape, html, el, valueSlot, isName(component, source, binding)));
  const parts = statement.split(valueSlot);
  const { unless } = binding;
  const written = unless === undefined ? undefined : component.captures.find((capture) => capture.written !== undefined && capture.expression.start === unless.start);
  out.insert(`${depth}${written === undefined ? "" : `if (!$p${written.slot}) `}`);
  parts.forEach((part, at) => {
    if (at > 0) writeValue(out, component, source, binding);
    out.insert(part);
  });
  out.insert(parts.at(-1)?.endsWith("}") ? "\n" : ";\n");
}

function groups(component: ComponentModel, indices: readonly number[]): Binding[][] {
  const found: Binding[][] = [];
  for (const index of indices) {
    const binding = component.bindings[index];
    if (binding === undefined) continue;
    const last = found.at(-1);
    if (last !== undefined && last[0]?.element === binding.element) last.push(binding);
    else found.push([binding]);
  }
  return found;
}

export function writeFreeze(out: Splice, component: ComponentModel, depth: string, received: readonly StateVariable[] = []): void {
  const held = [...keptStates(component), ...received].map((state) => (state.origin === "store" || state.origin === "context" ? fieldRead(component, state) : (state.local ?? state.name)));
  if (held.length > 0) out.insert(`${depth}$freeze([${held.join(", ")}]);\n`);
}

function writeShown(out: Splice, component: ComponentModel, binding: Binding, el: string, depth: string): void {
  const { target } = binding;
  if (!component.dev || (target.kind !== "property" && target.kind !== "boolean") || target.name !== "hidden") return;
  out.insert(`${depth}$shown(${el}, ${JSON.stringify(component.id)}, ${component.bindings.indexOf(binding)});\n`);
}

export function writeCheck(out: Splice, component: ComponentModel, source: string, binding: Binding, depth: string): void {
  const side = sideOf(component, binding.element);
  if (side !== undefined) out.insert(`${depth}if (${sideTest(component, side)}) {\n`);
  const outer = side === undefined ? depth : depth + indent;
  onElement(out, component, source, [binding], outer, false, (el, inner) => {
    out.insert(`${inner}$same(${el}, ${JSON.stringify(component.id)}, ${component.bindings.indexOf(binding)}, ($copy) => {\n`);
    writeStatement(out, component, source, binding, "$copy", inner + indent);
    out.insert(`${inner}});\n`);
    writeShown(out, component, binding, el, inner);
  });
  if (side !== undefined) out.insert(`${depth}}\n`);
}

export const isCheckable = (component: ComponentModel, { mask, target }: Binding): boolean =>
  target.kind !== "pass" && component.states.every(({ origin, bit }) => origin === undefined || (mask & (1 << bit)) === 0);

export function writeChecks(out: Splice, component: ComponentModel, source: string): void {
  const single = component.elements
    .filter(({ count, marker }) => count === "one" && sideOf(component, marker) !== marker)
    .map(({ marker }) => `[${marker}, ${lookupName(marker)}]`)
    .concat(needsFlush(component) ? component.lists.filter(({ scope, each }) => each === "one" && copiesIn(component, scope) === undefined).map(({ marker }) => `[${marker}, $t${marker}]`) : []);
  if (single.length > 0) out.insert(`${indent}$find(${JSON.stringify(component.id)}, [${single.join(", ")}]);\n`);
  for (const binding of component.bindings) {
    if (copiesAround(component, binding.element) === undefined && isCheckable(component, binding)) writeCheck(out, component, source, binding, indent);
  }
}

// Runs `write` for the element of a group of bindings, or for each of them, with its loop values in scope.
function onElement(
  out: Splice,
  component: ComponentModel,
  source: string,
  group: readonly Binding[],
  depth: string,
  inFlush: boolean,
  write: (el: string, depth: string) => void,
): void {
  const marker = group[0]?.element ?? -1;
  const ranges = group.map((binding) => binding.expression);
  const many = elementOf(component, marker)?.each === "many" && sideOf(component, marker) !== marker;
  if (!many && (!readsLoop(component, marker, ranges) || sharedLoop(component, marker, inFlush) !== undefined)) {
    write(lookupName(marker), depth);
    return;
  }
  const el = many ? "$el" : lookupName(marker);
  out.insert(many ? `${depth}${lookupName(marker)}.forEach(($el) => {\n` : `${depth}{\n`);
  writeLoopLocals(out, component, source, marker, el, ranges, depth + indent);
  write(el, depth + indent);
  out.insert(many ? `${depth}});\n` : `${depth}}\n`);
}

function writeBlock(out: Splice, component: ComponentModel, source: string, indices: readonly number[], depth: string): void {
  for (const group of groups(component, indices)) {
    onElement(out, component, source, group, depth, true, (el, inner) => {
      if (group[0]?.target.kind === "pass") {
        writePush(out, component, source, group, group[0].element === -1 ? "$core" : el, inner);
        return;
      }
      for (const binding of group) {
        writeStatement(out, component, source, binding, el, inner);
        writeShown(out, component, binding, el, inner);
      }
    });
  }
}

export function writeBlocks(out: Splice, component: ComponentModel, source: string, blocks: readonly FlushBlock[], mask: string, depth: string): void {
  for (const block of blocks) {
    if ("projection" in block) {
      writeProjection(out, component, source, block, mask, depth);
    } else if ("sides" in block) {
      writeConditionalBlock(out, component, source, block, mask, depth);
    } else if ("list" in block) {
      writeClientList(out, component, source, component.lists[block.list] as ClientList, block.mask, mask, depth);
    } else if (block.mask === undefined) {
      writeBlock(out, component, source, block.bindings, depth);
    } else {
      out.insert(`${depth}if (${mask} & ${block.mask}) {\n`);
      writeBlock(out, component, source, block.bindings, depth + indent);
      out.insert(`${depth}}\n`);
    }
  }
}

function writePass(out: Splice, component: ComponentModel, source: string, depth: string): void {
  if (component.dev) writeFreeze(out, component, depth, [...sharedReads(component), ...component.states.filter(({ origin, local }) => origin === "live" && local !== undefined)]);
  if (pulls(component) && !isReentrant(component)) writeSeen(out, component, depth);
  writeTold(out, component, depth);
  if (hasDirty(component)) out.insert(`${depth}const $mask = $dirty;\n${depth}$dirty = 0;\n`);
  writeDrops(out, component, hasDirty(component), false, depth);
  writeBlocks(out, component, source, component.flush.blocks, "$mask", depth);
  writeEffects(out, component, source, depth);
}

export function writeFlush(out: Splice, component: ComponentModel, source: string): void {
  const value = passesValue(component);
  const [one, two, three, four] = [1, 2, 3, 4].map((times) => indent.repeat(times)) as [string, string, string, string];
  out.insert(`${one}const $flush = ${component.removable ? "$me.bind(" : ""}(${value ? "$v" : ""}) => {\n`);
  if (isReentrant(component)) {
    out.insert(`${two}if ($busy) return${value ? " $v" : ""};\n${two}$busy = 1;\n`);
    const counted = component.dev && hasEffectsInFlush(component);
    if (counted) out.insert(`${two}let $pass = 0;\n${two}let $by;\n`);
    if (pulls(component)) out.insert(`${two}$pull();\n`);
    out.insert(`${two}try {\n${three}do {\n`);
    if (counted) out.insert(`${four}$by = undefined;\n`);
    writePass(out, component, source, four);
    const more = pulls(component) ? "$pull()" : "$dirty";
    const again = counted ? `${more} && !$loop(${JSON.stringify(component.id)}, ++$pass, $by)` : more;
    out.insert(`${three}} while (${again});\n${two}} finally {\n${three}$busy = 0;\n`);
    writeSends(out, component, three);
    out.insert(`${two}}\n`);
  } else {
    writePass(out, component, source, two);
    writeSends(out, component, two);
  }
  if (value) out.insert(`${two}return $v;\n`);
  out.insert(`${one}}${component.removable ? ")" : ""};\n`);
}

export function writeRun(out: Splice, depth: string, flushes: boolean, guarded: boolean, block: boolean, write: (depth: string) => void): void {
  if (flushes && guarded) {
    out.insert(`${depth}try {\n`);
    write(depth + indent);
    out.insert(`${depth}} finally {\n${depth}${indent}$flush();\n${depth}}\n`);
    return;
  }
  const inner = block ? depth + indent : depth;
  if (block) out.insert(`${depth}{\n`);
  write(inner);
  if (flushes) out.insert(`${inner}$flush();\n`);
  if (block) out.insert(`${depth}}\n`);
}

export function writeWrappers(out: Splice, component: ComponentModel): void {
  for (const { name, wrapper } of component.clientFunctions) {
    if (wrapper === undefined) continue;
    const parameters = wrapper.parameters ? "...$args" : "";
    const call = wrapper.callsThis ? `${name}.call(this${parameters === "" ? "" : `, ${parameters}`})` : `${name}(${parameters})`;
    const body = wrapper.guarded ? `{ try { return ${call}; } finally { $flush(); } }` : `$flush(${call})`;
    if (!wrapper.callsThis) out.insert(`${indent}const $w_${name} = (${parameters}) => ${body};\n`);
    else out.insert(`${indent}const $w_${name} = function (${parameters}) ${wrapper.guarded ? body : `{ return ${body}; }`};\n`);
  }
}

function isChecked(component: ComponentModel, assignment: Assignment): boolean {
  return assignment.form !== "pattern" && assignment.form !== "loop" && !assignment.toggles && (assignment.mask & effectMask(component)) !== 0;
}

export function usesOld(component: ComponentModel): boolean {
  if (!hasDirty(component) && !keepsSends(component)) return false;
  return component.assignments.some((assignment) => {
    if (marksOf(component, assignment) === "") return false;
    if (!isChecked(component, assignment)) return assignment.late && assignment.used;
    return assignment.form === "postfix" ? assignment.used : assignment.interrupted;
  });
}

function marksOf(component: ComponentModel, { mask }: Assignment): string {
  const sent = sendsOf(component, mask);
  const own = component.states.reduce((all, { origin, bit }) => (origin === undefined ? all : all & ~(1 << bit)), mask);
  const marks = [...(own !== 0 && hasDirty(component) ? [`$dirty |= ${own}`] : []), ...(sent !== 0 && keepsSends(component) ? [`$out |= ${sent}`] : [])];
  return marks.join(", ");
}

function writeChecked(out: Splice, component: ComponentModel, assignment: Assignment, copy: (range: Range) => void): void {
  const { name, form, operator, target, value, range, used } = assignment;
  const set = `(${marksOf(component, assignment)})`;
  if (form === "postfix" && used) {
    out.insert("($old = ", range.start);
    copy(range);
    out.insert(`, Object.is($old, ${name}) || ${set}, $old)`);
  } else if (assignment.interrupted && value !== undefined) {
    out.insert(`($old = ${operator === "" ? "" : `${name} ${operator} (`}`, range.start);
    copy(value);
    out.insert(`${operator === "" ? "" : ")"}, Object.is(${name}, ${name} = $old) || ${set}${used ? ", $old" : ""})`);
  } else {
    out.insert(`(Object.is(${name}, ${form === "postfix" ? operator : ""}`, range.start);
    copy(form === "postfix" ? target : range);
    out.insert(`) || ${set}${used ? `, ${name}` : ""})`);
  }
}

export function writeAssignment(out: Splice, component: ComponentModel, assignment: Assignment, copy: (range: Range) => void): void {
  const { form, range, value, late, used } = assignment;
  const set = marksOf(component, assignment);
  if (set === "") {
    copy(range);
    return;
  }
  if (form === "loop" && value !== undefined) {
    copy({ start: range.start, end: value.start });
    out.insert(`{ ${set}; `);
    copy(value);
    out.insert(" }");
  } else if (isChecked(component, assignment)) {
    writeChecked(out, component, assignment, copy);
  } else {
    out.insert(late ? (used ? "($old = " : "(") : `(${set}, `, range.start);
    copy(range);
    out.insert(late ? `, ${set}${used ? ", $old" : ""})` : ")");
  }
}

function runRewrite(run: Run, source: string): Rewrite {
  const { body, last, guarded } = run;
  return {
    ...body,
    write(out, copy) {
      if (guarded) {
        out.insert(last === undefined ? "{ try { return " : "{ try ", body.start);
        copy(body);
        out.insert(last === undefined ? "; } finally { $flush(); } }" : " finally { $flush(); } }");
      } else if (last === undefined) {
        out.insert("$flush(", body.start);
        copy(body);
        out.insert(")");
      } else {
        copy({ start: body.start, end: last });
        out.insert(`${source[last - 1] === ";" ? "" : ";"} $flush();`);
        copy({ start: last, end: body.end });
      }
    },
  };
}

export function runRewrites(component: ComponentModel, source: string): Rewrite[] {
  return needsFlush(component) ? component.runs.map((run) => runRewrite(run, source)) : [];
}

export function flushRewrites(component: ComponentModel): Rewrite[] {
  if (!needsFlush(component)) return [];
  const waits = component.runs.flatMap((run) => run.awaits).map((operand): Rewrite => ({
    ...operand,
    write(out, copy) {
      out.insert("$flush(", operand.start);
      copy(operand);
      out.insert(")");
    },
  }));
  const wrapped = component.clientFunctions.flatMap(({ name, wrapper, values }) =>
    wrapper === undefined ? [] : values.map(({ range, shorthand }): Rewrite => ({ ...range, write: (out) => out.insert(`${shorthand ? `${name}: ` : ""}$w_${name}`, range.start) })),
  );
  const assignments = hasDirty(component) || keepsSends(component) ? component.assignments.map((assignment): Rewrite => ({ ...assignment.range, write: (out, copy) => writeAssignment(out, component, assignment, copy) })) : [];
  return [...waits, ...wrapped, ...assignments];
}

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

// Where an instance can be removed, the code after an `await` runs as the instance again, and what runs while it waits does not.
export function waitRewrites(component: ComponentModel): Rewrite[] {
  if (!component.removable) return [];
  return component.waits.map((wait) => bodyRewrite(component, wait));
}

export function awaitRewrites(component: ComponentModel): Rewrite[] {
  if (!component.removable) return [];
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
