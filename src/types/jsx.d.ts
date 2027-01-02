interface Function {
  /**
   * Gives a behaviour its props, which are plain data: `use={copy.with({ text: link })}`.
   *
   * More: `npx statosphere guide effects`.
   */
  with<Props>(this: JSX.Behaviour<Props>, props: NoInfer<Props>): JSX.BehaviourReference;
}

interface InterestEvent extends Event {
  readonly source: Element | null;
}

declare namespace JSX {
  type Value = string | number | boolean | null | undefined;
  type Class = Value | readonly Class[] | { readonly [name: string]: boolean | null | undefined };
  type CamelCaseStyle = { readonly [Name in keyof CSSStyleDeclaration as Name extends string ? (Name extends Lowercase<Name> ? never : Name) : never]?: never };
  type Style = string | false | null | ({ readonly [property: string]: string | number | boolean | null | undefined } & CamelCaseStyle);
  type Key = string | number;
  /**
   * When the script of a component or a behaviour is fetched and started.
   *
   * More: `npx statosphere guide effects`.
   */
  type Load = "eager" | "visible" | "idle" | "interact" | { readonly media: string } | { readonly interact: string };
  // biome-ignore lint/suspicious/noConfusingVoidType: a behaviour returns nothing or its cleanup
  type Behaviour<Props = never> = (root: never, props: Props) => void | (() => void);
  type BehaviourReference = import("../../dist/render/behaviour.js").BehaviourReference;
  type Handler<Type = Event, Target = EventTarget | null> = { handle(event: Type & { readonly currentTarget: Target }): void }["handle"];
  type Handlers<Target, Events = HandlerEvents> = {
    [Name in keyof Events & string as Name | `${Name}Capture`]?: Handler<Events[Name], Target>;
  };
  type Child = import("../../dist/index.js").Children;
  type Element = import("../../dist/render/html.js").Html;
  type ElementType = keyof IntrinsicElements | ((props: never) => Child);
  interface ElementChildrenAttribute {
    children: unknown;
  }
  interface IntrinsicAttributes {
    /**
     * Names a row of a list that follows state, so that it keeps its element when the list changes. It must be unique in the list and is not written to the page.
     *
     * More: `npx statosphere guide lists`.
     */
    key?: Key;
    /**
     * When the script is fetched and started. The HTML is there from the start.
     *
     * - `"eager"`: with the page, as without `load`
     * - `"visible"`: near the window
     * - `"idle"`: when the browser is idle
     * - `"interact"`: on the first hover, focus or touch
     * - `{ interact: id }`: the same, or on the element with that id
     * - `{ media: query }`: when the media query matches
     *
     * A click before the script has come is lost.
     *
     * More: `npx statosphere guide effects`.
     */
    load?: Load;
  }
  interface Reserved {
    children?: Child;
    /**
     * Names a row of a list that follows state, so that it keeps its element when the list changes. It must be unique in the list and is not written to the page.
     *
     * More: `npx statosphere guide lists`.
     */
    key?: Key;
    /**
     * When the script is fetched and started. The HTML is there from the start.
     *
     * - `"eager"`: with the page, as without `load`
     * - `"visible"`: near the window
     * - `"idle"`: when the browser is idle
     * - `"interact"`: on the first hover, focus or touch
     * - `{ interact: id }`: the same, or on the element with that id
     * - `{ media: query }`: when the media query matches
     *
     * A click before the script has come is lost.
     *
     * More: `npx statosphere guide effects`.
     */
    load?: Load;
    /**
     * Puts the element into a `$ref`, or into a `$ref.all` in a loop: `ref={field}`.
     *
     * More: `npx statosphere guide effects`.
     */
    ref?: globalThis.Element | readonly globalThis.Element[];
    /**
     * Runs a behaviour on the element: the default export of a `.client.ts` file, or that with its props, `use={copy.with({ text: link })}`.
     *
     * More: `npx statosphere guide effects`.
     */
    use?: Behaviour | BehaviourReference;
    [data: `data-${string}`]: Value;
  }
  interface OpenAttributes extends Reserved {
    [attribute: string]: unknown;
  }
  interface HandlerEvents {
    onAbort: Event;
    onAnimationCancel: AnimationEvent;
    onAnimationEnd: AnimationEvent;
    onAnimationIteration: AnimationEvent;
    onAnimationStart: AnimationEvent;
    onAuxClick: PointerEvent;
    onBeforeInput: InputEvent;
    onBeforeMatch: Event;
    onBeforeToggle: ToggleEvent;
    onBlur: FocusEvent;
    onCanPlay: Event;
    onCanPlayThrough: Event;
    onCancel: Event;
    onChange: Event;
    onClick: PointerEvent;
    onClose: Event;
    onCommand: CommandEvent;
    onCompositionEnd: CompositionEvent;
    onCompositionStart: CompositionEvent;
    onCompositionUpdate: CompositionEvent;
    onContentVisibilityAutoStateChange: ContentVisibilityAutoStateChangeEvent;
    onContextLost: Event;
    onContextMenu: PointerEvent;
    onContextRestored: Event;
    onCopy: ClipboardEvent;
    onCueChange: Event;
    onCut: ClipboardEvent;
    onDblClick: MouseEvent;
    onDrag: DragEvent;
    onDragEnd: DragEvent;
    onDragEnter: DragEvent;
    onDragLeave: DragEvent;
    onDragOver: DragEvent;
    onDragStart: DragEvent;
    onDrop: DragEvent;
    onDurationChange: Event;
    onEmptied: Event;
    onEnded: Event;
    onError: Event;
    onFocus: FocusEvent;
    onFocusIn: FocusEvent;
    onFocusOut: FocusEvent;
    onFormData: FormDataEvent;
    onFullscreenChange: Event;
    onFullscreenError: Event;
    onGotPointerCapture: PointerEvent;
    onInput: InputEvent;
    onInterest: InterestEvent;
    onInvalid: Event;
    onKeyDown: KeyboardEvent;
    onKeyPress: KeyboardEvent;
    onKeyUp: KeyboardEvent;
    onLoad: Event;
    onLoadStart: Event;
    onLoadedData: Event;
    onLoadedMetadata: Event;
    onLoseInterest: InterestEvent;
    onLostPointerCapture: PointerEvent;
    onMouseDown: MouseEvent;
    onMouseEnter: MouseEvent;
    onMouseLeave: MouseEvent;
    onMouseMove: MouseEvent;
    onMouseOut: MouseEvent;
    onMouseOver: MouseEvent;
    onMouseUp: MouseEvent;
    onPaste: ClipboardEvent;
    onPause: Event;
    onPlay: Event;
    onPlaying: Event;
    onPointerCancel: PointerEvent;
    onPointerDown: PointerEvent;
    onPointerEnter: PointerEvent;
    onPointerLeave: PointerEvent;
    onPointerMove: PointerEvent;
    onPointerOut: PointerEvent;
    onPointerOver: PointerEvent;
    onPointerRawUpdate: PointerEvent;
    onPointerUp: PointerEvent;
    onProgress: Event;
    onRateChange: Event;
    onReset: Event;
    onScroll: Event;
    onScrollEnd: Event;
    onScrollSnapChange: Event;
    onScrollSnapChanging: Event;
    onSecurityPolicyViolation: SecurityPolicyViolationEvent;
    onSeeked: Event;
    onSeeking: Event;
    onSelect: Event;
    onSelectStart: Event;
    onSelectionChange: Event;
    onSlotChange: Event;
    onStalled: Event;
    onSubmit: SubmitEvent;
    onSuspend: Event;
    onTimeUpdate: Event;
    onToggle: ToggleEvent;
    onTouchCancel: TouchEvent;
    onTouchEnd: TouchEvent;
    onTouchMove: TouchEvent;
    onTouchStart: TouchEvent;
    onTransitionCancel: TransitionEvent;
    onTransitionEnd: TransitionEvent;
    onTransitionRun: TransitionEvent;
    onTransitionStart: TransitionEvent;
    onVolumeChange: Event;
    onWaiting: Event;
    onWheel: WheelEvent;
  }
  interface MediaHandlerEvents extends HandlerEvents {
    onEncrypted: MediaEncryptedEvent;
    onWaitingForKey: Event;
  }
  interface VideoHandlerEvents extends MediaHandlerEvents {
    onEnterPictureInPicture: PictureInPictureEvent;
    onLeavePictureInPicture: PictureInPictureEvent;
    onResize: Event;
  }
  interface CanvasHandlerEvents extends HandlerEvents {
    onWebGLContextCreationError: WebGLContextEvent;
    onWebGLContextLost: WebGLContextEvent;
    onWebGLContextRestored: WebGLContextEvent;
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
    interestfor?: Value;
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
    interestfor?: Value;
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
    interestfor?: Value;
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
    containertiming?: Value;
    containertimingignore?: Value;
    customelementregistry?: Value;
    dir?: Value;
    draggable?: Value;
    elementtiming?: Value;
    exportparts?: Value;
    headingoffset?: Value;
    headingreset?: Value;
    hidden?: Value;
    inert?: Value;
    is?: Value;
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
    virtualkeyboardpolicy?: Value;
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
    xmlns?: Value;
  }
  interface HTMLHyperlinkElementUtilsAttributes extends Reserved {
    href?: Value;
    target?: Value;
  }
  interface HTMLIFrameElementAttributes extends HTMLElementAttributes {
    align?: Value;
    allow?: Value;
    allowfullscreen?: Value;
    credentialless?: Value;
    csp?: Value;
    frameborder?: Value;
    height?: Value;
    loading?: Value;
    longdesc?: Value;
    marginheight?: Value;
    marginwidth?: Value;
    name?: Value;
    privatetoken?: Value;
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
    alpha?: Value;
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
    switch?: Value;
    type?: Value;
    usemap?: Value;
    value?: Value;
    webkitdirectory?: Value;
    width?: Value;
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
    color?: Value;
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
    controlslist?: Value;
    crossorigin?: Value;
    disableremoteplayback?: Value;
    loading?: Value;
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
    for?: Value;
    shadowrootclonable?: Value;
    shadowrootcustomelementregistry?: Value;
    shadowrootdelegatesfocus?: Value;
    shadowrootmode?: Value;
    shadowrootserializable?: Value;
    shadowrootslotassignment?: Value;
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
    a: HTMLAnchorElementAttributes & Handlers<HTMLAnchorElement>;
    abbr: HTMLElementAttributes & Handlers<HTMLElement>;
    address: HTMLElementAttributes & Handlers<HTMLElement>;
    animate: OpenAttributes & Handlers<SVGAnimateElement>;
    animateMotion: OpenAttributes & Handlers<SVGAnimateMotionElement>;
    animateTransform: OpenAttributes & Handlers<SVGAnimateTransformElement>;
    annotation: OpenAttributes & Handlers<MathMLElement>;
    "annotation-xml": OpenAttributes & Handlers<MathMLElement>;
    area: HTMLAreaElementAttributes & Handlers<HTMLAreaElement>;
    article: HTMLElementAttributes & Handlers<HTMLElement>;
    aside: HTMLElementAttributes & Handlers<HTMLElement>;
    audio: HTMLMediaElementAttributes & Handlers<HTMLAudioElement, MediaHandlerEvents>;
    b: HTMLElementAttributes & Handlers<HTMLElement>;
    base: HTMLBaseElementAttributes & Handlers<HTMLBaseElement>;
    bdi: HTMLElementAttributes & Handlers<HTMLElement>;
    bdo: HTMLElementAttributes & Handlers<HTMLElement>;
    blockquote: HTMLQuoteElementAttributes & Handlers<HTMLQuoteElement>;
    body: HTMLBodyElementAttributes & Handlers<HTMLBodyElement>;
    br: HTMLBRElementAttributes & Handlers<HTMLBRElement>;
    button: HTMLButtonElementAttributes & Handlers<HTMLButtonElement>;
    canvas: HTMLCanvasElementAttributes & Handlers<HTMLCanvasElement, CanvasHandlerEvents>;
    caption: HTMLTableCaptionElementAttributes & Handlers<HTMLTableCaptionElement>;
    circle: OpenAttributes & Handlers<SVGCircleElement>;
    cite: HTMLElementAttributes & Handlers<HTMLElement>;
    clipPath: OpenAttributes & Handlers<SVGClipPathElement>;
    code: HTMLElementAttributes & Handlers<HTMLElement>;
    col: HTMLTableColElementAttributes & Handlers<HTMLTableColElement>;
    colgroup: HTMLTableColElementAttributes & Handlers<HTMLTableColElement>;
    data: HTMLDataElementAttributes & Handlers<HTMLDataElement>;
    datalist: HTMLElementAttributes & Handlers<HTMLDataListElement>;
    dd: HTMLElementAttributes & Handlers<HTMLElement>;
    defs: OpenAttributes & Handlers<SVGDefsElement>;
    del: HTMLModElementAttributes & Handlers<HTMLModElement>;
    desc: OpenAttributes & Handlers<SVGDescElement>;
    details: HTMLDetailsElementAttributes & Handlers<HTMLDetailsElement>;
    dfn: HTMLElementAttributes & Handlers<HTMLElement>;
    dialog: HTMLDialogElementAttributes & Handlers<HTMLDialogElement>;
    div: HTMLDivElementAttributes & Handlers<HTMLDivElement>;
    dl: HTMLDListElementAttributes & Handlers<HTMLDListElement>;
    dt: HTMLElementAttributes & Handlers<HTMLElement>;
    ellipse: OpenAttributes & Handlers<SVGEllipseElement>;
    em: HTMLElementAttributes & Handlers<HTMLElement>;
    embed: HTMLEmbedElementAttributes & Handlers<HTMLEmbedElement>;
    feBlend: OpenAttributes & Handlers<SVGFEBlendElement>;
    feColorMatrix: OpenAttributes & Handlers<SVGFEColorMatrixElement>;
    feComponentTransfer: OpenAttributes & Handlers<SVGFEComponentTransferElement>;
    feComposite: OpenAttributes & Handlers<SVGFECompositeElement>;
    feConvolveMatrix: OpenAttributes & Handlers<SVGFEConvolveMatrixElement>;
    feDiffuseLighting: OpenAttributes & Handlers<SVGFEDiffuseLightingElement>;
    feDisplacementMap: OpenAttributes & Handlers<SVGFEDisplacementMapElement>;
    feDistantLight: OpenAttributes & Handlers<SVGFEDistantLightElement>;
    feDropShadow: OpenAttributes & Handlers<SVGFEDropShadowElement>;
    feFlood: OpenAttributes & Handlers<SVGFEFloodElement>;
    feFuncA: OpenAttributes & Handlers<SVGFEFuncAElement>;
    feFuncB: OpenAttributes & Handlers<SVGFEFuncBElement>;
    feFuncG: OpenAttributes & Handlers<SVGFEFuncGElement>;
    feFuncR: OpenAttributes & Handlers<SVGFEFuncRElement>;
    feGaussianBlur: OpenAttributes & Handlers<SVGFEGaussianBlurElement>;
    feImage: OpenAttributes & Handlers<SVGFEImageElement>;
    feMerge: OpenAttributes & Handlers<SVGFEMergeElement>;
    feMergeNode: OpenAttributes & Handlers<SVGFEMergeNodeElement>;
    feMorphology: OpenAttributes & Handlers<SVGFEMorphologyElement>;
    feOffset: OpenAttributes & Handlers<SVGFEOffsetElement>;
    fePointLight: OpenAttributes & Handlers<SVGFEPointLightElement>;
    feSpecularLighting: OpenAttributes & Handlers<SVGFESpecularLightingElement>;
    feSpotLight: OpenAttributes & Handlers<SVGFESpotLightElement>;
    feTile: OpenAttributes & Handlers<SVGFETileElement>;
    feTurbulence: OpenAttributes & Handlers<SVGFETurbulenceElement>;
    fieldset: HTMLFieldSetElementAttributes & Handlers<HTMLFieldSetElement>;
    figcaption: HTMLElementAttributes & Handlers<HTMLElement>;
    figure: HTMLElementAttributes & Handlers<HTMLElement>;
    filter: OpenAttributes & Handlers<SVGFilterElement>;
    footer: HTMLElementAttributes & Handlers<HTMLElement>;
    foreignObject: OpenAttributes & Handlers<SVGForeignObjectElement>;
    form: HTMLFormElementAttributes & Handlers<HTMLFormElement>;
    g: OpenAttributes & Handlers<SVGGElement>;
    h1: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    h2: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    h3: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    h4: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    h5: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    h6: HTMLHeadingElementAttributes & Handlers<HTMLHeadingElement>;
    head: HTMLElementAttributes & Handlers<HTMLHeadElement>;
    header: HTMLElementAttributes & Handlers<HTMLElement>;
    hgroup: HTMLElementAttributes & Handlers<HTMLElement>;
    hr: HTMLHRElementAttributes & Handlers<HTMLHRElement>;
    html: HTMLHtmlElementAttributes & Handlers<HTMLHtmlElement>;
    i: HTMLElementAttributes & Handlers<HTMLElement>;
    iframe: HTMLIFrameElementAttributes & Handlers<HTMLIFrameElement>;
    image: OpenAttributes & Handlers<SVGImageElement>;
    img: HTMLImageElementAttributes & Handlers<HTMLImageElement>;
    input: HTMLInputElementAttributes & Handlers<HTMLInputElement>;
    ins: HTMLModElementAttributes & Handlers<HTMLModElement>;
    kbd: HTMLElementAttributes & Handlers<HTMLElement>;
    label: HTMLLabelElementAttributes & Handlers<HTMLLabelElement>;
    legend: HTMLLegendElementAttributes & Handlers<HTMLLegendElement>;
    li: HTMLLIElementAttributes & Handlers<HTMLLIElement>;
    line: OpenAttributes & Handlers<SVGLineElement>;
    linearGradient: OpenAttributes & Handlers<SVGLinearGradientElement>;
    link: HTMLLinkElementAttributes & Handlers<HTMLLinkElement>;
    maction: OpenAttributes & Handlers<MathMLElement>;
    main: HTMLElementAttributes & Handlers<HTMLElement>;
    map: HTMLMapElementAttributes & Handlers<HTMLMapElement>;
    mark: HTMLElementAttributes & Handlers<HTMLElement>;
    marker: OpenAttributes & Handlers<SVGMarkerElement>;
    mask: OpenAttributes & Handlers<SVGMaskElement>;
    math: OpenAttributes & Handlers<MathMLElement>;
    menu: HTMLMenuElementAttributes & Handlers<HTMLMenuElement>;
    merror: OpenAttributes & Handlers<MathMLElement>;
    meta: HTMLMetaElementAttributes & Handlers<HTMLMetaElement>;
    metadata: OpenAttributes & Handlers<SVGMetadataElement>;
    meter: HTMLMeterElementAttributes & Handlers<HTMLMeterElement>;
    mfrac: OpenAttributes & Handlers<MathMLElement>;
    mi: OpenAttributes & Handlers<MathMLElement>;
    mmultiscripts: OpenAttributes & Handlers<MathMLElement>;
    mn: OpenAttributes & Handlers<MathMLElement>;
    mo: OpenAttributes & Handlers<MathMLElement>;
    mover: OpenAttributes & Handlers<MathMLElement>;
    mpadded: OpenAttributes & Handlers<MathMLElement>;
    mpath: OpenAttributes & Handlers<SVGMPathElement>;
    mphantom: OpenAttributes & Handlers<MathMLElement>;
    mprescripts: OpenAttributes & Handlers<MathMLElement>;
    mroot: OpenAttributes & Handlers<MathMLElement>;
    mrow: OpenAttributes & Handlers<MathMLElement>;
    ms: OpenAttributes & Handlers<MathMLElement>;
    mspace: OpenAttributes & Handlers<MathMLElement>;
    msqrt: OpenAttributes & Handlers<MathMLElement>;
    mstyle: OpenAttributes & Handlers<MathMLElement>;
    msub: OpenAttributes & Handlers<MathMLElement>;
    msubsup: OpenAttributes & Handlers<MathMLElement>;
    msup: OpenAttributes & Handlers<MathMLElement>;
    mtable: OpenAttributes & Handlers<MathMLElement>;
    mtd: OpenAttributes & Handlers<MathMLElement>;
    mtext: OpenAttributes & Handlers<MathMLElement>;
    mtr: OpenAttributes & Handlers<MathMLElement>;
    munder: OpenAttributes & Handlers<MathMLElement>;
    munderover: OpenAttributes & Handlers<MathMLElement>;
    nav: HTMLElementAttributes & Handlers<HTMLElement>;
    noscript: HTMLElementAttributes & Handlers<HTMLElement>;
    object: HTMLObjectElementAttributes & Handlers<HTMLObjectElement>;
    ol: HTMLOListElementAttributes & Handlers<HTMLOListElement>;
    optgroup: HTMLOptGroupElementAttributes & Handlers<HTMLOptGroupElement>;
    option: HTMLOptionElementAttributes & Handlers<HTMLOptionElement>;
    output: HTMLOutputElementAttributes & Handlers<HTMLOutputElement>;
    p: HTMLParagraphElementAttributes & Handlers<HTMLParagraphElement>;
    path: OpenAttributes & Handlers<SVGPathElement>;
    pattern: OpenAttributes & Handlers<SVGPatternElement>;
    picture: HTMLElementAttributes & Handlers<HTMLPictureElement>;
    polygon: OpenAttributes & Handlers<SVGPolygonElement>;
    polyline: OpenAttributes & Handlers<SVGPolylineElement>;
    pre: HTMLPreElementAttributes & Handlers<HTMLPreElement>;
    progress: HTMLProgressElementAttributes & Handlers<HTMLProgressElement>;
    q: HTMLQuoteElementAttributes & Handlers<HTMLQuoteElement>;
    radialGradient: OpenAttributes & Handlers<SVGRadialGradientElement>;
    rect: OpenAttributes & Handlers<SVGRectElement>;
    rp: HTMLElementAttributes & Handlers<HTMLElement>;
    rt: HTMLElementAttributes & Handlers<HTMLElement>;
    ruby: HTMLElementAttributes & Handlers<HTMLElement>;
    s: HTMLElementAttributes & Handlers<HTMLElement>;
    samp: HTMLElementAttributes & Handlers<HTMLElement>;
    script: HTMLScriptElementAttributes & Handlers<HTMLScriptElement>;
    search: HTMLElementAttributes & Handlers<HTMLElement>;
    section: HTMLElementAttributes & Handlers<HTMLElement>;
    select: HTMLSelectElementAttributes & Handlers<HTMLSelectElement>;
    semantics: OpenAttributes & Handlers<MathMLElement>;
    set: OpenAttributes & Handlers<SVGSetElement>;
    slot: HTMLSlotElementAttributes & Handlers<HTMLSlotElement>;
    small: HTMLElementAttributes & Handlers<HTMLElement>;
    source: HTMLSourceElementAttributes & Handlers<HTMLSourceElement>;
    span: HTMLElementAttributes & Handlers<HTMLSpanElement>;
    stop: OpenAttributes & Handlers<SVGStopElement>;
    strong: HTMLElementAttributes & Handlers<HTMLElement>;
    style: HTMLStyleElementAttributes & Handlers<HTMLStyleElement>;
    sub: HTMLElementAttributes & Handlers<HTMLElement>;
    summary: HTMLElementAttributes & Handlers<HTMLElement>;
    sup: HTMLElementAttributes & Handlers<HTMLElement>;
    svg: OpenAttributes & Handlers<SVGSVGElement>;
    switch: OpenAttributes & Handlers<SVGSwitchElement>;
    symbol: OpenAttributes & Handlers<SVGSymbolElement>;
    table: HTMLTableElementAttributes & Handlers<HTMLTableElement>;
    tbody: HTMLTableSectionElementAttributes & Handlers<HTMLTableSectionElement>;
    td: HTMLTableCellElementAttributes & Handlers<HTMLTableCellElement>;
    template: HTMLTemplateElementAttributes & Handlers<HTMLTemplateElement>;
    text: OpenAttributes & Handlers<SVGTextElement>;
    textPath: OpenAttributes & Handlers<SVGTextPathElement>;
    textarea: HTMLTextAreaElementAttributes & Handlers<HTMLTextAreaElement>;
    tfoot: HTMLTableSectionElementAttributes & Handlers<HTMLTableSectionElement>;
    th: HTMLTableCellElementAttributes & Handlers<HTMLTableCellElement>;
    thead: HTMLTableSectionElementAttributes & Handlers<HTMLTableSectionElement>;
    time: HTMLTimeElementAttributes & Handlers<HTMLTimeElement>;
    title: HTMLElementAttributes & Handlers<HTMLTitleElement>;
    tr: HTMLTableRowElementAttributes & Handlers<HTMLTableRowElement>;
    track: HTMLTrackElementAttributes & Handlers<HTMLTrackElement>;
    tspan: OpenAttributes & Handlers<SVGTSpanElement>;
    u: HTMLElementAttributes & Handlers<HTMLElement>;
    ul: HTMLUListElementAttributes & Handlers<HTMLUListElement>;
    use: OpenAttributes & Handlers<SVGUseElement>;
    var: HTMLElementAttributes & Handlers<HTMLElement>;
    video: HTMLVideoElementAttributes & Handlers<HTMLVideoElement, VideoHandlerEvents>;
    view: OpenAttributes & Handlers<SVGViewElement>;
    wbr: HTMLElementAttributes & Handlers<HTMLElement>;
  }
}
