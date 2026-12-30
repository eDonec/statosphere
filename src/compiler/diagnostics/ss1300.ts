import type { DiagnosticDefinition } from "./index.ts";

const ss1300 = {
  code: "SS1300",
  severity: "error",
  message: (found: string, isComponent: boolean, prop?: string) =>
    prop !== undefined
      ? `A row of this list is ${found}, and \`${prop}\` gives it something other than an element of HTML.\nThe browser shows, hides and moves a row as one element, whose attributes the compiler reads here.`
      : isComponent
      ? `A row of this list is ${found}, and the compiler cannot see that it always returns one host element.\nThe browser shows, hides and moves a row as one element, so the component needs a single \`return\`, at its end, of an element such as \`<li>\`, and a name the compiler can follow to its declaration.`
      : `A row of this list is ${found}, not one host element or a component that returns one.\nThe browser shows, hides and moves a row as one element.`,
  fix: (_found: string, isComponent: boolean, prop?: string) =>
    prop !== undefined
      ? `Give it an element, \`${prop}={<a href="/x" />}\`, or write the element in the callback and put the component inside it: \`<li key={item.id}>…</li>\`.`
      : isComponent
      ? "Return one host element from the component, or write the element in the callback and put the component inside it: `<li key={item.id}>…</li>`."
      : "Return one host element with a `key` from the callback, and put the rest inside it: `<li key={item.id}>…</li>`. A list held in state may choose between elements, `item.done ? <li key={item.id}>…</li> : <p key={item.id}>…</p>`; to leave an item out, filter the list before `.map()`.",
} satisfies DiagnosticDefinition<[found: string, isComponent: boolean, prop?: string]>;

export default ss1300;
