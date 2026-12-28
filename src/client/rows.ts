type Started = Element & { $end?: () => void };

const each = (row: Element, run: (element: Element) => void): void => {
  run(row);
  for (const element of row.children) each(element, run);
  if (row.localName === "template") for (const element of (row as HTMLTemplateElement).content.children) each(element, run);
};

// Ends what the components of a row that left its list have started.
export const drop = (row: Element): void =>
  each(row, (element) => {
    try {
      (element as Started).$end?.();
    } catch (error) {
      reportError(error);
    }
  });

// Gives the copy of a row template ids of its own, and leaves the ids of the templates inside it to their own rows.
export const fresh = (row: Element, count: number): void =>
  each(row, (element) => {
    for (const { name, value } of element.attributes) if (value.includes("-r0_")) element.setAttribute(name, value.replace(/-r0_((?:-r0_)*)/g, `-r${count}_$1`));
  });
