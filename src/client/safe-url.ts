export const safeUrl = (url: string, media: boolean): string =>
  /^.((?![^/?#]*:)|https?:|mailto:|tel:)|^1(blob:|data:image\/)/i.test(+media + url.replace(/^[\0- ]+|[\t\n\r]/g, "")) ? url : "#";
