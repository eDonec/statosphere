// Why a `load` on a component with no element of its own is refused, from its text and in the render.
export const rootlessLoad = (tag: string): readonly [why: string, fix: string] => [
  "It returns a provider or several elements there, and nothing of those can come into view or be touched. The components inside it read what it provides, so it starts with the page.",
  `Remove \`load\`, or write it on a component inside \`<${tag}>\` that uses no live context.`,
];
