export function report(line: string): void {
  const log = ((globalThis as { log?: string[] }).log ??= []);
  log.push(line);
}
