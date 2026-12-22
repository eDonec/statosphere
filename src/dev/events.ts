import type { ServerResponse } from "node:http";

export interface ShownError {
  title: string;
  text: string;
}

export interface ChangedComponent {
  id: string;
  url: string;
  code: string;
}

export type DevChange =
  | { type: "html" }
  | { type: "component"; components: readonly ChangedComponent[] }
  | { type: "css"; changes: readonly { from: string; to: string }[] }
  | { type: "reload" }
  | { type: "error"; errors: readonly ShownError[] };

export interface EventStream {
  add(res: ServerResponse, first: DevChange, version: number): void;
  send(changes: readonly DevChange[], version: number): void;
  close(): void;
}

export function createEventStream(server: string): EventStream {
  const open = new Set<ServerResponse>();
  const text = ({ type, ...payload }: DevChange, version: number): string =>
    `event: ${type}\ndata: ${JSON.stringify({ server, version, ...payload })}\n\n`;
  return {
    add(res, first, version) {
      if (res.destroyed) return;
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
      res.write(text(first, version));
      open.add(res);
      res.on("close", () => open.delete(res));
    },
    send(changes, version) {
      for (const res of open) for (const change of changes) res.write(text(change, version));
    },
    close() {
      for (const res of open) res.end();
      open.clear();
    },
  };
}
