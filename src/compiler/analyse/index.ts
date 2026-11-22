import { type Diagnostic, location } from "../diagnostics/index.ts";
import {
  type ComponentFunction,
  isHostTag,
  isJsxAttribute,
  isJsxSpreadAttribute,
  type JsxTagged,
  jsxAttributeName,
  type Node,
  type Rune,
  runeOf,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";
import type { Queries } from "../ts/queries.ts";
import type { Session } from "../ts/session.ts";
import { findComponents } from "./components.ts";
import { setIds } from "./ids.ts";
import type { ComponentModel, ModuleModel } from "./model.ts";

export interface AnalyseInput {
  file: string;
  root: string;
  srcDir: string;
  tree: SourceFile;
  session: Session;
  queries: Queries;
  pageModule: boolean;
  ids?: ReadonlyMap<string, string>;
}

export interface Analysis {
  model: ModuleModel;
  diagnostics: readonly Diagnostic[];
}

export interface ComponentWork extends Omit<ComponentModel, "fn"> {
  fn: ComponentFunction;
}

export interface Work {
  input: AnalyseInput;
  components: ComponentWork[];
  diagnostics: Diagnostic[];
}

const runeMilestones: Partial<Record<Rune, number>> = {
  $effect: 3,
  $client: 3,
  $ref: 3,
  $use: 3,
  $resource: 5,
  $context: 6,
  $store: 6,
};

const attributeMilestones: ReadonlyMap<string, number> = new Map([
  ["ref", 3],
  ["use", 3],
  ["load", 3],
  ["key", 4],
]);

function refuseNamed(tree: SourceFile, file: string): void {
  const refuse = (node: Node, what: string, ending: string): never => {
    throw new Error(`${location(tree.text, file, node.getStart())}: ${what} ${ending}`);
  };
  const arrives = (milestone: number | undefined): string =>
    milestone === undefined
      ? "is not compiled in Milestone 1; no milestone builds it yet."
      : `is not compiled in Milestone 1; it arrives in Milestone ${milestone}.`;
  const laterTask = "is not compiled yet; a later task of this milestone builds it.";

  walk(tree, (node) => {
    const rune = runeOf(node);
    if (rune !== undefined) {
      const milestone = runeMilestones[rune];
      if (milestone !== undefined) refuse(node, `A call of \`${rune}\``, arrives(milestone));
      if (rune === "$state" || rune === "$derived") refuse(node, `A call of \`${rune}\``, laterTask);
    }
    if (isJsxSpreadAttribute(node)) {
      if (isHostTag(node.parent.parent as JsxTagged)) refuse(node, "A spread attribute on a host element", arrives(undefined));
    } else if (isJsxAttribute(node)) {
      const name = jsxAttributeName(node);
      const milestone = attributeMilestones.get(name);
      if (milestone !== undefined) refuse(node, `The \`${name}\` attribute`, arrives(milestone));
      const host = isHostTag(node.parent.parent as JsxTagged);
      if (/^on[A-Z]/.test(name) || (host && /^on/i.test(name))) refuse(node, `The \`${name}\` handler`, laterTask);
    }
    return undefined;
  });
}

export function analyse(input: AnalyseInput): Analysis {
  refuseNamed(input.tree, input.file);
  const work: Work = { input, components: [], diagnostics: [] };
  findComponents(work);
  setIds(work);
  const components = work.components.map(
    ({ fn, ...component }): ComponentModel => ({ ...component, fn: { start: fn.getStart(), end: fn.end } }),
  );
  return {
    model: { file: input.file, components, clientImports: [], clientScope: [], clientOnlyImports: [] },
    diagnostics: work.diagnostics,
  };
}
