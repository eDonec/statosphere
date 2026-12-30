import { findJsxAttribute, jsxOpenings, jsxTagName } from "../ts/nodes.ts";
import { reportForm, type Work } from "./index.ts";

// What `<Slot>` adds in the browser to a component that puts it nowhere.
export function refuseLost(work: Work): void {
  const { tree, lost = [] } = work.input;
  const found = lost.filter(({ kind }) => kind !== "fixed");
  if (found.length === 0) return;
  const openings = new Map(jsxOpenings(tree).map((opening) => [opening.getStart(), opening]));
  for (const { at, given, prop, component, by, kind } of found) {
    const opening = openings.get(at);
    if (opening === undefined) continue;
    const own = findJsxAttribute(opening, prop);
    const tag = jsxTagName(opening);
    const name = component.includes("$") ? undefined : component;
    reportForm(
      work,
      own ?? (given === undefined ? undefined : findJsxAttribute(opening, given)) ?? opening,
      own === undefined && given !== undefined ? `${name === undefined ? "The function" : `\`<${name}>\``} in \`${given}\` of \`<${tag}>\`, to which \`<Slot>\` in \`${by}\` adds \`${prop}\`,` : `\`${prop}\` on \`<${tag}>\`, which is given a component that does not take it,`,
      kind === "handler" ? "The handler is put on the element by the component that writes it." : `It follows state, and the component that writes the element has to put it there. ${name === undefined ? "The function" : `\`${name}\``} neither names \`${prop}\` nor takes the rest of its props, so it would be lost.`,
      `Let ${name === undefined ? "the function" : `\`${name}\``} take the rest of its props and put them on its element: \`({ children, ...rest }) => <button type="button" {...rest}>{children}</button>\`.`,
    );
  }
}
