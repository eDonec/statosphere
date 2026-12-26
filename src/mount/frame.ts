import { attachRecorded, install } from "../dev/browser/record.ts";
import { type Frame, frameKey, frameName } from "./window.ts";

install(globalThis as unknown as Record<string, unknown>);

const scope = globalThis as unknown as { [frameKey]?: Map<string, Frame> };
scope[frameKey] ??= new Map();
scope[frameKey].set(frameName(import.meta.url), { load: (url) => import(url), attach: attachRecorded });
