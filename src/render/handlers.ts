export const $given = (): never => {
  throw new Error("The build called a handler that a component is given. A function under a name such as `onPick` runs in the browser only: call it in a handler, or give one that the build needs a name that does not start with `on`.");
};

export function refuseFunction(prop: string, file: string, position: string): never {
  const [what, form] = prop.startsWith("on") ? ["the handler", "() => …"] : ["it", "(…) => …"];
  throw new Error(`${file}:${position}: The prop \`${prop}\` holds a function the build cannot send to the browser. Write ${what} in the component that passes it, such as \`${prop}={${form}}\`.`);
}

const sent = new WeakSet<object>();

// Notes a function that the client code of the component gives as well.
export function $gives<Value>(value: Value): Value {
  if (typeof value === "function") sent.add(value);
  return value;
}

// Stands in the build for a function under another name than `on*` that only the browser can run.
export const $only = (prop: string, file: string, position: string): (() => never) =>
  $gives(() => {
    throw new Error(`${file}:${position}: The build called \`${prop}\`, a function that changes state or reads what only the browser has. The component that gets it may call it in a handler or an effect, and not while it is rendered. Leave that out of the function, or do it in a handler.`);
  });

export function $takes(given: Readonly<Record<string, unknown>>, file: string, position: string): void {
  for (const [prop, value] of Object.entries(given)) if (typeof value === "function" && value !== $given && !sent.has(value)) refuseFunction(prop, file, position);
}
