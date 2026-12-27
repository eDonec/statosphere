import type { DiagnosticDefinition } from "./index.ts";

type Part = "root" | "marker" | "start";

const ss1320 = {
  code: "SS1320",
  severity: "error",
  message: (name: string, part: Part, prop?: string) => {
    if (part === "start") return `The first value of \`${name}\` is read from the prop \`${prop}\`, which follows state, and this instance stands in a branch that is hidden at build.\nThe prop has no value there yet, and \`${name}\` would keep the missing one once the branch is shown.`;
    return part === "root"
      ? `\`<${name}>\` is a branch in a row of a client list, and it contains a live component.\nThe page makes such a row from a template, which holds no instance of its own to start.`
      : `\`<${name}>\` is a branch of a condition on state, and it contains an element that another component binds.\nAn inactive branch sits in a \`<template>\`, where that component cannot find its element.`;
  },
  fix: (name: string, part: Part, prop?: string) => (part === "start" ? `const ${name} = $derived(${prop});` : `<div hidden={!condition}><${name}>…</${name}></div>`),
} satisfies DiagnosticDefinition<[name: string, part: Part, prop?: string]>;

export default ss1320;
