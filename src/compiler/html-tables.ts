export const voidElementsSource = "HTML Living Standard, section 13.1.2 Elements: void elements";

export const voidElements: ReadonlySet<string> = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

export const booleanAttributesSource = "HTML Living Standard, Index, Attributes: every attribute whose value is \"Boolean attribute\"";

export const booleanAttributes: ReadonlySet<string> = new Set([
  "allowfullscreen",
  "alpha",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected",
  "shadowrootclonable",
  "shadowrootcustomelementregistry",
  "shadowrootdelegatesfocus",
  "shadowrootserializable",
]);

export const urlAttributesSource = "SPEC.md section 21, URL attributes";

export const urlAttributes: ReadonlySet<string> = new Set(["href", "src", "action", "formaction", "poster"]);

export const mediaElementsSource = "SPEC.md section 21, media src";

export const mediaElements: ReadonlySet<string> = new Set(["img", "video", "audio", "source", "track"]);

export const reactAttributeNamesSource = "HTML Living Standard, Index, Attributes: the HTML name of each React name";

export const reactAttributeNames: ReadonlyMap<string, string> = new Map([
  ["className", "class"],
  ["htmlFor", "for"],
  ["tabIndex", "tabindex"],
  ["readOnly", "readonly"],
  ["maxLength", "maxlength"],
  ["minLength", "minlength"],
  ["autoFocus", "autofocus"],
  ["autoComplete", "autocomplete"],
  ["autoPlay", "autoplay"],
  ["playsInline", "playsinline"],
  ["colSpan", "colspan"],
  ["rowSpan", "rowspan"],
  ["srcSet", "srcset"],
  ["srcDoc", "srcdoc"],
  ["crossOrigin", "crossorigin"],
  ["httpEquiv", "http-equiv"],
  ["acceptCharset", "accept-charset"],
  ["charSet", "charset"],
  ["encType", "enctype"],
  ["noValidate", "novalidate"],
  ["formAction", "formaction"],
  ["spellCheck", "spellcheck"],
  ["contentEditable", "contenteditable"],
  ["inputMode", "inputmode"],
  ["enterKeyHint", "enterkeyhint"],
  ["useMap", "usemap"],
  ["dateTime", "datetime"],
  ["allowFullScreen", "allowfullscreen"],
  ["referrerPolicy", "referrerpolicy"],
  ["hrefLang", "hreflang"],
]);
