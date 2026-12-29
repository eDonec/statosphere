import { realpathSync } from "node:fs";

// The one name of a file: the path behind a link, a `subst` drive or a short name of Windows. That of a file that is missing stays as it is.
export function realPath(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}
