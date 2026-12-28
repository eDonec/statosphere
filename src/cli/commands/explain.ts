import type { Analysis } from "../../compiler/analyse/index.ts";
import type { ComponentModel, MarkedElement } from "../../compiler/analyse/model.ts";
import { listsIn } from "../../compiler/analyse/rows.ts";
import { fieldsOf } from "../../build/report.ts";
import type { DiagnosticCode } from "../../compiler/diagnostics/index.ts";
import { guideCommand } from "../../compiler/diagnostics/print.ts";
import { emitClient } from "../../compiler/emit-client/index.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { compileSite } from "./check.ts";

interface Found {
  analysis: Analysis;
  component: ComponentModel;
}

function nameOf({ analysis, component }: Found): string {
  return `${analysis.model.file}#${component.name}`;
}

function tagOf(source: string, { wrapper, opening }: MarkedElement): string {
  return wrapper ? "span" : (/^<\s*([^\s/<>]+)/.exec(source.slice(opening.start, opening.end))?.[1] ?? "");
}

function usesOf(component: ComponentModel, marker: number): string[] {
  const uses: [string, boolean][] = [
    ["binding", [...component.bindings, ...listsIn(component).flatMap(({ bindings }) => bindings)].some(({ element }) => element === marker)],
    ["handler", component.handlers.some(({ element }) => element === marker)],
    ["given a handler", component.gives.some(({ element }) => element === marker)],
    ["ref", component.refs.some(({ elements }) => elements.includes(marker))],
    ["row", component.projections.some(({ element }) => element === marker) || listsIn(component).some(({ root }) => root === marker)],
    ["branch", [...component.conditionals, ...listsIn(component).flatMap(({ conditionals }) => conditionals)].some(({ sides }) => sides.some((side) => side.marker === marker))],
  ];
  return uses.flatMap(([use, used]) => (used ? [use] : []));
}

function markersOf(component: ComponentModel): { marker: number; element: MarkedElement | undefined }[] {
  const { elements } = component;
  const isShape = new Set(listsIn(component).flatMap(({ shapes }) => shapes));
  const inRows = listsIn(component).flatMap((list) => [...(isShape.has(list) ? [] : [{ marker: list.marker, element: undefined }]), ...list.elements.map((element) => ({ marker: element.marker, element }))]);
  return [...elements.map((element) => ({ marker: element.marker, element })), ...inRows].sort((a, b) => a.marker - b.marker);
}

function capturesOf(source: string, component: ComponentModel): string[] {
  return [...component.captures]
    .sort((a, b) => (a.element ?? -1) - (b.element ?? -1) || a.slot - b.slot)
    .map(({ slot, scope, expression, pick }) => {
      const text = `${slot} ${scope} ${source.slice(expression.start, expression.end).replace(/\s*\n\s*/g, " ")}`;
      return pick === undefined ? text : `${text}, ${pick.each ? "of each item" : "only"} { ${fieldsOf(pick.fields)} }`;
    });
}

function partsOf({ analysis, component }: Found, server: string): [title: string, text: string][] {
  const { source, model } = analysis;
  const { name, id, live } = component;
  return [
    ["component", [`file: ${model.file}`, `name: ${name}`, `id: ${live ? id : "none"}`, live ? "live" : "static"].join("\n")],
    ["markers", markersOf(component).map(({ marker, element }) => [marker, element === undefined ? "template" : tagOf(source, element), ...usesOf(component, marker)].join(" ")).join("\n")],
    ["captures", capturesOf(source, component).join("\n")],
    ["server", server],
    ...(live ? [["client", emitClient({ sourceText: source, model }).code] as [string, string]] : []),
  ];
}

export async function explain(cwd: string, names: readonly string[], flags: Flags, io: Io): Promise<number> {
  const [name] = names;
  if (name === undefined || names.length > 1) {
    io.err(`stato explain takes one name, a component's or <file>#<name>, got ${names.length}.`);
    return 1;
  }
  if (/^ss\d{4}$/i.test(name)) {
    io.err(`${name.toUpperCase()} is the code of a diagnostic, not a component. Run ${guideCommand(name.toUpperCase() as DiagnosticCode)}.`);
    return 1;
  }
  const { server, found: problems } = await compileSite(cwd, flags.config, { types: false });
  for (const { text } of problems) io.err(text);
  if (server === undefined) return 1;

  const all = [...server.models.values()].flatMap((analysis) => analysis.model.components.map((component): Found => ({ analysis, component })));
  const listed = all.filter((found, index) => all.findIndex((other) => nameOf(other) === nameOf(found)) === index);
  const matches = listed.filter((found) => found.component.name === name || nameOf(found) === name);
  const [found] = matches;
  if (found === undefined || matches.length > 1) {
    const behaviour = server.components.find((live) => live.behaviour === true && (live.name === name || live.file === name || `${live.file}#default` === name));
    if (found === undefined && behaviour !== undefined) {
      io.err(`${behaviour.file} is a behaviour. A behaviour is not a component and is not explained.`);
      return 1;
    }
    const problem = found === undefined ? `No component of a page is named "${name}".` : `More than one component is named "${name}".`;
    io.err([`${problem} Name one of these:`, ...(found === undefined ? listed : matches).map((candidate) => `  ${nameOf(candidate)}`)].join("\n"));
    return 1;
  }
  const times = all.filter((other) => nameOf(other) === nameOf(found)).length;
  if (times > 1) {
    const { model } = found.analysis;
    io.err(`"${found.component.name}" is declared ${times} times in ${model.file}. This is the first; rename the ${times > 2 ? "others" : "other"} to explain ${times > 2 ? "them" : "it"}.`);
  }
  const parts = partsOf(found, server.codes.get(found.analysis.model.file) ?? "");
  io.out(parts.map(([title, text]) => `== ${title} ==\n${text === "" ? "" : `${text.trimEnd()}\n`}`).join("\n").trimEnd());
  return 0;
}
