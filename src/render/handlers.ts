// Stands in the build for a handler that a parent gives in the browser.
export const $given = (): void => {};

export function refuseFunction(prop: string, file: string, position: string): never {
  throw new Error(`${file}:${position}: The prop \`${prop}\` holds a function the build cannot send to the browser. Write the handler in the component that passes it, such as \`${prop}={() => …}\`.`);
}

export function $takes(given: Readonly<Record<string, unknown>>, file: string, position: string): void {
  for (const [prop, value] of Object.entries(given)) if (typeof value === "function" && value !== $given) refuseFunction(prop, file, position);
}
