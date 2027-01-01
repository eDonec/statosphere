import type { DiagnosticDefinition } from "./index.ts";

const ss1001 = {
  code: "SS1001",
  severity: "error",
  message: (name: string, tag?: string, called?: boolean | "text" | "choice" | "name") =>
    called === "choice"
      ? `\`${name}\` is a live component and returns what a choice of functions makes, \`${tag}\`, which has no name.\nThe script of \`${name}\` starts the element that the function makes, and finds the function by the name it is called with.`
      : called === "text"
      ? `A function that \`${name}\` is given as \`${tag}\` returns no HTML element.\n\`${name}\` calls it with what follows state, so the function is a component of its own, whose script starts on the element it returns.`
      : tag !== undefined && called === true
      ? `\`${name}\` is a live component and returns what \`${tag}\` makes, and the compiler cannot find a function that is given for it.\nThe script of \`${name}\` starts the element that the function makes, so the compiler has to know which function that is.`
      : tag !== undefined && called !== "name"
      ? `\`${name}\` is a live component and returns \`<${tag}>\`, whose component the compiler cannot find.\nThe script of \`${name}\` starts the component it returns, so the compiler has to know which one that is.`
      : `\`${name}\` is a live component and must return one HTML element.\nThe root element is where the instance lives: the compiler writes its id there and the script attaches to it.`,
  fix: (name: string, tag?: string, called?: boolean | "text" | "choice" | "name") => (called === "choice" ? `Give the choice a name: \`const show = ${tag};\`, then \`return show({ … })\`.` : called === "text" ? "Put one element around what it returns, for example `(given) => <span>{given.name}</span>`." : called === "name" ? `Write the element out in each \`return\`, \`return ${tag};\`, in place of the constant that holds it.` : called === true ? `Write the function where the component is used, \`<${name} ${tag}={(props) => <a {...props} />}>\`, or give one by the name it is declared with at the top level of a module of the site. One inside an object that is spread is not found: write it as an attribute as well, \`{...held} ${tag}={held.${tag}}\`. It returns one element: a text has none to start.` : tag === undefined ? "Wrap what it returns in one element, for example `<div>…</div>`." : `<div><${tag} … /></div>`),
} satisfies DiagnosticDefinition<[name: string, tag?: string, called?: boolean | "text" | "choice" | "name"]>;

export default ss1001;
