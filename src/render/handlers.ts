export const $given = (): never => {
  throw new Error("The build called a handler that a component is given. A function under a name such as `onPick`, or one that changes state, runs in the browser only: call it in a handler or an effect. One that the build needs changes no state and has a name that does not start with `on`.");
};

export function refuseFunction(prop: string, file: string, position: string): never {
  throw new Error(`${file}:${position}: The prop \`${prop}\` holds a function the build cannot send to the browser. Write the handler in the component that passes it, such as \`${prop}={() => …}\`.`);
}

export function $takes(given: Readonly<Record<string, unknown>>, file: string, position: string): void {
  for (const [prop, value] of Object.entries(given)) if (typeof value === "function" && value !== $given) refuseFunction(prop, file, position);
}
