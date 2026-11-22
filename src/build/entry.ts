const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function importName(index: number): string {
  const letter = String.fromCharCode(97 + (index % 26));
  return index < 26 ? letter : `${letter}${Math.floor(index / 26)}`;
}

function scriptString(text: string): string {
  return JSON.stringify(text).replaceAll("<", "\\u003c");
}

export function pageEntry(
  components: readonly { id: string; load: string }[],
  chunks: ReadonlyMap<string, string>,
): string | undefined {
  if (components.length === 0) return undefined;
  const lazy = components.find((component) => component.load !== "eager");
  if (lazy !== undefined) throw new Error(`The load strategy "${lazy.load}" arrives in Milestone 3.`);
  const sorted = [...components].sort((a, b) => byCodeUnit(a.id, b.id));
  const imports = sorted.map((component, index) => {
    const chunk = chunks.get(component.id);
    if (chunk === undefined) throw new Error(`The client build wrote no chunk for the component ${component.id}.`);
    return `import ${importName(index)} from${scriptString(chunk)};`;
  });
  const map = sorted.map((component, index) => `${component.id}:${importName(index)}`).join(",");
  return `${imports.join("")}const M={${map}};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}`;
}
