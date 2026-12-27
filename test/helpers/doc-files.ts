const pathLine = /^\*\*`([^`]+)`\*\*$/;

export function filesOf(page: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [, title = "", text = ""] of page.matchAll(/^(\*\*`.+`\*\*)\n\n```\w*\n([\s\S]*?)^```$/gm)) files[pathLine.exec(title)?.[1] ?? title] = text;
  return files;
}
