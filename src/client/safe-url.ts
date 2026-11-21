export function safeUrl(url: string, media: boolean): string {
  let start = 0;
  while (start < url.length && url.charCodeAt(start) <= 0x20) start += 1;
  const clean = url.slice(start).replace(/[\t\n\r]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(clean)?.[1]?.toLowerCase();
  if (scheme === undefined || scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel") {
    return url;
  }
  if (media && (scheme === "blob" || /^data:image\//i.test(clean))) return url;
  return "#";
}
