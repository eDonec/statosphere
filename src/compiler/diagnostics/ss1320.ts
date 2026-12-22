import type { DiagnosticDefinition } from "./index.ts";

const ss1320 = {
  code: "SS1320",
  severity: "error",
  message: (name: string, part: "root" | "marker") =>
    part === "root"
      ? `\`<${name}>\` is a branch of a condition on state, and it contains a live component.\nAn inactive branch sits in a \`<template>\`, where the page entry cannot reach, so the component would never start.`
      : `\`<${name}>\` is a branch of a condition on state, and it contains an element that another component binds.\nAn inactive branch sits in a \`<template>\`, where that component cannot find its element.`,
  fix: (name: string, _part: "root" | "marker") => `<div hidden={!condition}><${name}>…</${name}></div>`,
} satisfies DiagnosticDefinition<[name: string, part: "root" | "marker"]>;

export default ss1320;
