interface Function {
  with<Props>(this: JSX.Behaviour<Props>, props: NoInfer<Props>): JSX.BehaviourReference;
}

declare namespace JSX {
  type Value = string | number | boolean | null | undefined;
  type Class = Value | readonly Class[] | { readonly [name: string]: boolean | null | undefined };
  type Style = string | { readonly [property: string]: string | number | boolean | null | undefined };
  type Key = string | number;
  type Load = "eager" | "visible" | "idle" | "interact" | { readonly media: string };
  // biome-ignore lint/suspicious/noConfusingVoidType: a behaviour returns nothing or its cleanup
  type Behaviour<Props = never> = (root: never, props: Props) => void | (() => void);
  type BehaviourReference = import("../../dist/render/behaviour.js").BehaviourReference;
  type Handler = { handle(event: Event): void }["handle"];
  type ControlHandler<Control> = { handle(event: Event & { readonly currentTarget: Control }): void }["handle"];
  type Child = import("../../dist/index.js").Children;
  type Element = import("../../dist/render/html.js").Html;
  type ElementType = keyof IntrinsicElements | ((props: never) => Child);
  interface ElementChildrenAttribute {
    children: unknown;
  }
  interface IntrinsicAttributes {
    key?: Key;
    load?: Load;
  }
  interface Reserved {
    children?: Child;
    key?: Key;
    load?: Load;
    ref?: globalThis.Element | readonly globalThis.Element[];
    use?: Behaviour | BehaviourReference;
    [handler: `on${Capitalize<string>}`]: Handler | undefined;
    [data: `data-${string}`]: Value;
  }
  interface OpenAttributes extends Reserved {
    [attribute: string]: unknown;
  }
  interface ARIAMixinAttributes extends Reserved {
    "aria-activedescendant"?: Value;
    "aria-atomic"?: Value;
    "aria-autocomplete"?: Value;
    "aria-braillelabel"?: Value;
    "aria-brailleroledescription"?: Value;
    "aria-busy"?: Value;
    "aria-checked"?: Value;
    "aria-colcount"?: Value;
    "aria-colindex"?: Value;
    "aria-colindextext"?: Value;
    "aria-colspan"?: Value;
    "aria-controls"?: Value;
    "aria-current"?: Value;
    "aria-describedby"?: Value;
    "aria-description"?: Value;
    "aria-details"?: Value;
    "aria-disabled"?: Value;
    "aria-errormessage"?: Value;
    "aria-expanded"?: Value;
    "aria-flowto"?: Value;
    "aria-haspopup"?: Value;
    "aria-hidden"?: Value;
    "aria-invalid"?: Value;
    "aria-keyshortcuts"?: Value;
    "aria-label"?: Value;
    "aria-labelledby"?: Value;
    "aria-level"?: Value;
    "aria-live"?: Value;
    "aria-modal"?: Value;
    "aria-multiline"?: Value;
    "aria-multiselectable"?: Value;
    "aria-orientation"?: Value;
    "aria-owns"?: Value;
    "aria-placeholder"?: Value;
    "aria-posinset"?: Value;
    "aria-pressed"?: Value;
    "aria-readonly"?: Value;
    "aria-relevant"?: Value;
    "aria-required"?: Value;
    "aria-roledescription"?: Value;
    "aria-rowcount"?: Value;
    "aria-rowindex"?: Value;
    "aria-rowindextext"?: Value;
    "aria-rowspan"?: Value;
    "aria-selected"?: Value;
    "aria-setsize"?: Value;
    "aria-sort"?: Value;
    "aria-valuemax"?: Value;
    "aria-valuemin"?: Value;
    "aria-valuenow"?: Value;
    "aria-valuetext"?: Value;
    role?: Value;
  }
  interface ElementAttributes extends ARIAMixinAttributes {
    class?: Class;
    id?: Value;
    part?: Value;
    slot?: Value;
  }
  interface ElementCSSInlineStyleAttributes extends Reserved {
    style?: Style;
  }
  interface ElementContentEditableAttributes extends Reserved {
    contenteditable?: Value;
    enterkeyhint?: Value;
    inputmode?: Value;
  }
  interface HTMLAnchorElementAttributes extends HTMLElementAttributes, HTMLHyperlinkElementUtilsAttributes, HyperlinkElementUtilsAttributes {
    charset?: Value;
    coords?: Value;
    download?: Value;
    name?: Value;
    ping?: Value;
    referrerpolicy?: Value;
    rel?: Value;
    rev?: Value;
    shape?: Value;
  }
  interface HTMLAreaElementAttributes extends HTMLElementAttributes, HTMLHyperlinkElementUtilsAttributes, HyperlinkElementUtilsAttributes {
    alt?: Value;
    coords?: Value;
    download?: Value;
    nohref?: Value;
    ping?: Value;
    referrerpolicy?: Value;
    rel?: Value;
    shape?: Value;
  }
  interface HTMLBRElementAttributes extends HTMLElementAttributes {
    clear?: Value;
  }
  interface HTMLBaseElementAttributes extends HTMLElementAttributes {
    href?: Value;
    target?: Value;
  }
  interface HTMLBodyElementAttributes extends HTMLElementAttributes {
    alink?: Value;
    background?: Value;
    bgcolor?: Value;
    link?: Value;
    text?: Value;
    vlink?: Value;
  }
  interface HTMLButtonElementAttributes extends HTMLElementAttributes, PopoverTargetAttributes {
    command?: Value;
    commandfor?: Value;
    disabled?: Value;
    form?: Value;
    formaction?: Value;
    formenctype?: Value;
    formmethod?: Value;
    formnovalidate?: Value;
    formtarget?: Value;
    name?: Value;
    popovertarget?: Value;
    type?: Value;
    value?: Value;
  }
  interface HTMLCanvasElementAttributes extends HTMLElementAttributes {
    height?: Value;
    width?: Value;
  }
  interface HTMLDListElementAttributes extends HTMLElementAttributes {
    compact?: Value;
  }
  interface HTMLDataElementAttributes extends HTMLElementAttributes {
    value?: Value;
  }
  interface HTMLDetailsElementAttributes extends HTMLElementAttributes {
    name?: Value;
    open?: Value;
  }
  interface HTMLDialogElementAttributes extends HTMLElementAttributes {
    closedby?: Value;
    open?: Value;
  }
  interface HTMLDivElementAttributes extends HTMLElementAttributes {
    align?: Value;
  }
  interface HTMLElementAttributes extends ElementAttributes, ElementCSSInlineStyleAttributes, ElementContentEditableAttributes, HTMLOrSVGOrMathMLElementAttributes {
    accesskey?: Value;
    autocapitalize?: Value;
    autocorrect?: Value;
    dir?: Value;
    draggable?: Value;
    hidden?: Value;
    inert?: Value;
    itemid?: Value;
    itemprop?: Value;
    itemref?: Value;
    itemscope?: Value;
    itemtype?: Value;
    lang?: Value;
    popover?: Value;
    spellcheck?: Value;
    title?: Value;
    translate?: Value;
    writingsuggestions?: Value;
  }
  interface HTMLEmbedElementAttributes extends HTMLElementAttributes {
    align?: Value;
    height?: Value;
    name?: Value;
    src?: Value;
    type?: Value;
    width?: Value;
  }
  interface HTMLFieldSetElementAttributes extends HTMLElementAttributes {
    disabled?: Value;
    form?: Value;
    name?: Value;
  }
  interface HTMLFormElementAttributes extends HTMLElementAttributes {
    "accept-charset"?: Value;
    action?: Value;
    autocomplete?: Value;
    enctype?: Value;
    method?: Value;
    name?: Value;
    novalidate?: Value;
    rel?: Value;
    target?: Value;
  }
  interface HTMLHRElementAttributes extends HTMLElementAttributes {
    align?: Value;
    color?: Value;
    noshade?: Value;
    size?: Value;
    width?: Value;
  }
  interface HTMLHeadingElementAttributes extends HTMLElementAttributes {
    align?: Value;
  }
  interface HTMLHtmlElementAttributes extends HTMLElementAttributes {
    version?: Value;
  }
  interface HTMLHyperlinkElementUtilsAttributes extends Reserved {
    href?: Value;
    target?: Value;
  }
  interface HTMLIFrameElementAttributes extends HTMLElementAttributes {
    align?: Value;
    allow?: Value;
    allowfullscreen?: Value;
    frameborder?: Value;
    height?: Value;
    loading?: Value;
    longdesc?: Value;
    marginheight?: Value;
    marginwidth?: Value;
    name?: Value;
    referrerpolicy?: Value;
    sandbox?: Value;
    scrolling?: Value;
    src?: Value;
    srcdoc?: Value;
    width?: Value;
  }
  interface HTMLImageElementAttributes extends HTMLElementAttributes {
    align?: Value;
    alt?: Value;
    border?: Value;
    crossorigin?: Value;
    decoding?: Value;
    fetchpriority?: Value;
    height?: Value;
    hspace?: Value;
    ismap?: Value;
    loading?: Value;
    longdesc?: Value;
    lowsrc?: Value;
    name?: Value;
    referrerpolicy?: Value;
    sizes?: Value;
    src?: Value;
    srcset?: Value;
    usemap?: Value;
    vspace?: Value;
    width?: Value;
  }
  interface HTMLInputElementAttributes extends HTMLElementAttributes, PopoverTargetAttributes {
    accept?: Value;
    align?: Value;
    alt?: Value;
    autocomplete?: Value;
    capture?: Value;
    checked?: Value;
    colorspace?: Value;
    dirname?: Value;
    disabled?: Value;
    form?: Value;
    formaction?: Value;
    formenctype?: Value;
    formmethod?: Value;
    formnovalidate?: Value;
    formtarget?: Value;
    height?: Value;
    list?: Value;
    max?: Value;
    maxlength?: Value;
    min?: Value;
    minlength?: Value;
    multiple?: Value;
    name?: Value;
    pattern?: Value;
    placeholder?: Value;
    popovertarget?: Value;
    readonly?: Value;
    required?: Value;
    size?: Value;
    src?: Value;
    step?: Value;
    type?: Value;
    usemap?: Value;
    value?: Value;
    webkitdirectory?: Value;
    width?: Value;
    onChange?: ControlHandler<HTMLInputElement>;
    onInput?: ControlHandler<HTMLInputElement>;
  }
  interface HTMLLIElementAttributes extends HTMLElementAttributes {
    type?: Value;
    value?: Value;
  }
  interface HTMLLabelElementAttributes extends HTMLElementAttributes {
    for?: Value;
  }
  interface HTMLLegendElementAttributes extends HTMLElementAttributes {
    align?: Value;
  }
  interface HTMLLinkElementAttributes extends HTMLElementAttributes {
    as?: Value;
    blocking?: Value;
    charset?: Value;
    crossorigin?: Value;
    disabled?: Value;
    fetchpriority?: Value;
    href?: Value;
    hreflang?: Value;
    imagesizes?: Value;
    imagesrcset?: Value;
    integrity?: Value;
    media?: Value;
    referrerpolicy?: Value;
    rel?: Value;
    rev?: Value;
    sizes?: Value;
    target?: Value;
    type?: Value;
  }
  interface HTMLMapElementAttributes extends HTMLElementAttributes {
    name?: Value;
  }
  interface HTMLMediaElementAttributes extends HTMLElementAttributes {
    autoplay?: Value;
    controls?: Value;
    crossorigin?: Value;
    disableremoteplayback?: Value;
    loop?: Value;
    muted?: Value;
    preload?: Value;
    src?: Value;
  }
  interface HTMLMenuElementAttributes extends HTMLElementAttributes {
    compact?: Value;
  }
  interface HTMLMetaElementAttributes extends HTMLElementAttributes {
    charset?: Value;
    content?: Value;
    "http-equiv"?: Value;
    media?: Value;
    name?: Value;
    property?: Value;
    scheme?: Value;
  }
  interface HTMLMeterElementAttributes extends HTMLElementAttributes {
    high?: Value;
    low?: Value;
    max?: Value;
    min?: Value;
    optimum?: Value;
    value?: Value;
  }
  interface HTMLModElementAttributes extends HTMLElementAttributes {
    cite?: Value;
    datetime?: Value;
  }
  interface HTMLOListElementAttributes extends HTMLElementAttributes {
    compact?: Value;
    reversed?: Value;
    start?: Value;
    type?: Value;
  }
  interface HTMLObjectElementAttributes extends HTMLElementAttributes {
    align?: Value;
    archive?: Value;
    border?: Value;
    code?: Value;
    codebase?: Value;
    codetype?: Value;
    data?: Value;
    declare?: Value;
    form?: Value;
    height?: Value;
    hspace?: Value;
    name?: Value;
    standby?: Value;
    type?: Value;
    usemap?: Value;
    vspace?: Value;
    width?: Value;
  }
  interface HTMLOptGroupElementAttributes extends HTMLElementAttributes {
    disabled?: Value;
    label?: Value;
  }
  interface HTMLOptionElementAttributes extends HTMLElementAttributes {
    disabled?: Value;
    label?: Value;
    selected?: Value;
    value?: Value;
  }
  interface HTMLOrSVGOrMathMLElementAttributes extends Reserved {
    autofocus?: Value;
    nonce?: Value;
    tabindex?: Value;
  }
  interface HTMLOutputElementAttributes extends HTMLElementAttributes {
    for?: Value;
    form?: Value;
    name?: Value;
    value?: Value;
  }
  interface HTMLParagraphElementAttributes extends HTMLElementAttributes {
    align?: Value;
  }
  interface HTMLPreElementAttributes extends HTMLElementAttributes {
    width?: Value;
  }
  interface HTMLProgressElementAttributes extends HTMLElementAttributes {
    max?: Value;
    value?: Value;
  }
  interface HTMLQuoteElementAttributes extends HTMLElementAttributes {
    cite?: Value;
  }
  interface HTMLScriptElementAttributes extends HTMLElementAttributes {
    async?: Value;
    blocking?: Value;
    charset?: Value;
    crossorigin?: Value;
    defer?: Value;
    event?: Value;
    fetchpriority?: Value;
    for?: Value;
    integrity?: Value;
    nomodule?: Value;
    referrerpolicy?: Value;
    src?: Value;
    type?: Value;
  }
  interface HTMLSelectElementAttributes extends HTMLElementAttributes {
    autocomplete?: Value;
    disabled?: Value;
    form?: Value;
    multiple?: Value;
    name?: Value;
    required?: Value;
    size?: Value;
    value?: Value;
    onChange?: ControlHandler<HTMLSelectElement>;
    onInput?: ControlHandler<HTMLSelectElement>;
  }
  interface HTMLSlotElementAttributes extends HTMLElementAttributes {
    name?: Value;
  }
  interface HTMLSourceElementAttributes extends HTMLElementAttributes {
    height?: Value;
    media?: Value;
    sizes?: Value;
    src?: Value;
    srcset?: Value;
    type?: Value;
    width?: Value;
  }
  interface HTMLStyleElementAttributes extends HTMLElementAttributes {
    blocking?: Value;
    media?: Value;
    type?: Value;
  }
  interface HTMLTableCaptionElementAttributes extends HTMLElementAttributes {
    align?: Value;
  }
  interface HTMLTableCellElementAttributes extends HTMLElementAttributes {
    abbr?: Value;
    align?: Value;
    axis?: Value;
    bgcolor?: Value;
    char?: Value;
    charoff?: Value;
    colspan?: Value;
    headers?: Value;
    height?: Value;
    nowrap?: Value;
    rowspan?: Value;
    scope?: Value;
    valign?: Value;
    width?: Value;
  }
  interface HTMLTableColElementAttributes extends HTMLElementAttributes {
    align?: Value;
    char?: Value;
    charoff?: Value;
    span?: Value;
    valign?: Value;
    width?: Value;
  }
  interface HTMLTableElementAttributes extends HTMLElementAttributes {
    align?: Value;
    bgcolor?: Value;
    border?: Value;
    cellpadding?: Value;
    cellspacing?: Value;
    frame?: Value;
    rules?: Value;
    summary?: Value;
    width?: Value;
  }
  interface HTMLTableRowElementAttributes extends HTMLElementAttributes {
    align?: Value;
    bgcolor?: Value;
    char?: Value;
    charoff?: Value;
    valign?: Value;
  }
  interface HTMLTableSectionElementAttributes extends HTMLElementAttributes {
    align?: Value;
    char?: Value;
    charoff?: Value;
    valign?: Value;
  }
  interface HTMLTemplateElementAttributes extends HTMLElementAttributes {
    shadowrootclonable?: Value;
    shadowrootcustomelementregistry?: Value;
    shadowrootdelegatesfocus?: Value;
    shadowrootmode?: Value;
    shadowrootserializable?: Value;
  }
  interface HTMLTextAreaElementAttributes extends HTMLElementAttributes {
    autocomplete?: Value;
    cols?: Value;
    dirname?: Value;
    disabled?: Value;
    form?: Value;
    maxlength?: Value;
    minlength?: Value;
    name?: Value;
    placeholder?: Value;
    readonly?: Value;
    required?: Value;
    rows?: Value;
    value?: Value;
    wrap?: Value;
    onChange?: ControlHandler<HTMLTextAreaElement>;
    onInput?: ControlHandler<HTMLTextAreaElement>;
  }
  interface HTMLTimeElementAttributes extends HTMLElementAttributes {
    datetime?: Value;
  }
  interface HTMLTrackElementAttributes extends HTMLElementAttributes {
    default?: Value;
    kind?: Value;
    label?: Value;
    src?: Value;
    srclang?: Value;
  }
  interface HTMLUListElementAttributes extends HTMLElementAttributes {
    compact?: Value;
    type?: Value;
  }
  interface HTMLVideoElementAttributes extends HTMLMediaElementAttributes {
    disablepictureinpicture?: Value;
    height?: Value;
    playsinline?: Value;
    poster?: Value;
    width?: Value;
  }
  interface HyperlinkElementUtilsAttributes extends Reserved {
    hreflang?: Value;
    type?: Value;
  }
  interface PopoverTargetAttributes extends Reserved {
    popovertargetaction?: Value;
  }
  interface IntrinsicElements {
    a: HTMLAnchorElementAttributes;
    abbr: HTMLElementAttributes;
    address: HTMLElementAttributes;
    animate: OpenAttributes;
    animateMotion: OpenAttributes;
    animateTransform: OpenAttributes;
    annotation: OpenAttributes;
    "annotation-xml": OpenAttributes;
    area: HTMLAreaElementAttributes;
    article: HTMLElementAttributes;
    aside: HTMLElementAttributes;
    audio: HTMLMediaElementAttributes;
    b: HTMLElementAttributes;
    base: HTMLBaseElementAttributes;
    bdi: HTMLElementAttributes;
    bdo: HTMLElementAttributes;
    blockquote: HTMLQuoteElementAttributes;
    body: HTMLBodyElementAttributes;
    br: HTMLBRElementAttributes;
    button: HTMLButtonElementAttributes;
    canvas: HTMLCanvasElementAttributes;
    caption: HTMLTableCaptionElementAttributes;
    circle: OpenAttributes;
    cite: HTMLElementAttributes;
    clipPath: OpenAttributes;
    code: HTMLElementAttributes;
    col: HTMLTableColElementAttributes;
    colgroup: HTMLTableColElementAttributes;
    data: HTMLDataElementAttributes;
    datalist: HTMLElementAttributes;
    dd: HTMLElementAttributes;
    defs: OpenAttributes;
    del: HTMLModElementAttributes;
    desc: OpenAttributes;
    details: HTMLDetailsElementAttributes;
    dfn: HTMLElementAttributes;
    dialog: HTMLDialogElementAttributes;
    div: HTMLDivElementAttributes;
    dl: HTMLDListElementAttributes;
    dt: HTMLElementAttributes;
    ellipse: OpenAttributes;
    em: HTMLElementAttributes;
    embed: HTMLEmbedElementAttributes;
    feBlend: OpenAttributes;
    feColorMatrix: OpenAttributes;
    feComponentTransfer: OpenAttributes;
    feComposite: OpenAttributes;
    feConvolveMatrix: OpenAttributes;
    feDiffuseLighting: OpenAttributes;
    feDisplacementMap: OpenAttributes;
    feDistantLight: OpenAttributes;
    feDropShadow: OpenAttributes;
    feFlood: OpenAttributes;
    feFuncA: OpenAttributes;
    feFuncB: OpenAttributes;
    feFuncG: OpenAttributes;
    feFuncR: OpenAttributes;
    feGaussianBlur: OpenAttributes;
    feImage: OpenAttributes;
    feMerge: OpenAttributes;
    feMergeNode: OpenAttributes;
    feMorphology: OpenAttributes;
    feOffset: OpenAttributes;
    fePointLight: OpenAttributes;
    feSpecularLighting: OpenAttributes;
    feSpotLight: OpenAttributes;
    feTile: OpenAttributes;
    feTurbulence: OpenAttributes;
    fieldset: HTMLFieldSetElementAttributes;
    figcaption: HTMLElementAttributes;
    figure: HTMLElementAttributes;
    filter: OpenAttributes;
    footer: HTMLElementAttributes;
    foreignObject: OpenAttributes;
    form: HTMLFormElementAttributes;
    g: OpenAttributes;
    h1: HTMLHeadingElementAttributes;
    h2: HTMLHeadingElementAttributes;
    h3: HTMLHeadingElementAttributes;
    h4: HTMLHeadingElementAttributes;
    h5: HTMLHeadingElementAttributes;
    h6: HTMLHeadingElementAttributes;
    head: HTMLElementAttributes;
    header: HTMLElementAttributes;
    hgroup: HTMLElementAttributes;
    hr: HTMLHRElementAttributes;
    html: HTMLHtmlElementAttributes;
    i: HTMLElementAttributes;
    iframe: HTMLIFrameElementAttributes;
    image: OpenAttributes;
    img: HTMLImageElementAttributes;
    input: HTMLInputElementAttributes;
    ins: HTMLModElementAttributes;
    kbd: HTMLElementAttributes;
    label: HTMLLabelElementAttributes;
    legend: HTMLLegendElementAttributes;
    li: HTMLLIElementAttributes;
    line: OpenAttributes;
    linearGradient: OpenAttributes;
    link: HTMLLinkElementAttributes;
    maction: OpenAttributes;
    main: HTMLElementAttributes;
    map: HTMLMapElementAttributes;
    mark: HTMLElementAttributes;
    marker: OpenAttributes;
    mask: OpenAttributes;
    math: OpenAttributes;
    menu: HTMLMenuElementAttributes;
    merror: OpenAttributes;
    meta: HTMLMetaElementAttributes;
    metadata: OpenAttributes;
    meter: HTMLMeterElementAttributes;
    mfrac: OpenAttributes;
    mi: OpenAttributes;
    mmultiscripts: OpenAttributes;
    mn: OpenAttributes;
    mo: OpenAttributes;
    mover: OpenAttributes;
    mpadded: OpenAttributes;
    mpath: OpenAttributes;
    mphantom: OpenAttributes;
    mprescripts: OpenAttributes;
    mroot: OpenAttributes;
    mrow: OpenAttributes;
    ms: OpenAttributes;
    mspace: OpenAttributes;
    msqrt: OpenAttributes;
    mstyle: OpenAttributes;
    msub: OpenAttributes;
    msubsup: OpenAttributes;
    msup: OpenAttributes;
    mtable: OpenAttributes;
    mtd: OpenAttributes;
    mtext: OpenAttributes;
    mtr: OpenAttributes;
    munder: OpenAttributes;
    munderover: OpenAttributes;
    nav: HTMLElementAttributes;
    noscript: HTMLElementAttributes;
    object: HTMLObjectElementAttributes;
    ol: HTMLOListElementAttributes;
    optgroup: HTMLOptGroupElementAttributes;
    option: HTMLOptionElementAttributes;
    output: HTMLOutputElementAttributes;
    p: HTMLParagraphElementAttributes;
    path: OpenAttributes;
    pattern: OpenAttributes;
    picture: HTMLElementAttributes;
    polygon: OpenAttributes;
    polyline: OpenAttributes;
    pre: HTMLPreElementAttributes;
    progress: HTMLProgressElementAttributes;
    q: HTMLQuoteElementAttributes;
    radialGradient: OpenAttributes;
    rect: OpenAttributes;
    rp: HTMLElementAttributes;
    rt: HTMLElementAttributes;
    ruby: HTMLElementAttributes;
    s: HTMLElementAttributes;
    samp: HTMLElementAttributes;
    script: HTMLScriptElementAttributes;
    search: HTMLElementAttributes;
    section: HTMLElementAttributes;
    select: HTMLSelectElementAttributes;
    semantics: OpenAttributes;
    set: OpenAttributes;
    slot: HTMLSlotElementAttributes;
    small: HTMLElementAttributes;
    source: HTMLSourceElementAttributes;
    span: HTMLElementAttributes;
    stop: OpenAttributes;
    strong: HTMLElementAttributes;
    style: HTMLStyleElementAttributes;
    sub: HTMLElementAttributes;
    summary: HTMLElementAttributes;
    sup: HTMLElementAttributes;
    svg: OpenAttributes;
    switch: OpenAttributes;
    symbol: OpenAttributes;
    table: HTMLTableElementAttributes;
    tbody: HTMLTableSectionElementAttributes;
    td: HTMLTableCellElementAttributes;
    template: HTMLTemplateElementAttributes;
    text: OpenAttributes;
    textPath: OpenAttributes;
    textarea: HTMLTextAreaElementAttributes;
    tfoot: HTMLTableSectionElementAttributes;
    th: HTMLTableCellElementAttributes;
    thead: HTMLTableSectionElementAttributes;
    time: HTMLTimeElementAttributes;
    title: HTMLElementAttributes;
    tr: HTMLTableRowElementAttributes;
    track: HTMLTrackElementAttributes;
    tspan: OpenAttributes;
    u: HTMLElementAttributes;
    ul: HTMLUListElementAttributes;
    use: OpenAttributes;
    var: HTMLElementAttributes;
    video: HTMLVideoElementAttributes;
    view: OpenAttributes;
    wbr: HTMLElementAttributes;
  }
}
