/**
 * What a visit gets: a function that `stato look visits.ts` runs in a browser.
 *
 * More: `npx statosphere guide browser`.
 *
 * @example
 * ```ts
 * export async function theme({ open }: Visitor) {
 *   const page = await open("/", { width: 390 });
 *   await page.click("Dark theme");
 *   await page.picture("dark");
 * }
 * ```
 */
export interface Visitor {
  /** Opens a page and waits until it has loaded. A second one is a second tab with the same storage. */
  open(path: string, options?: VisitOptions): Promise<VisitPage>;
  /** Answers every request of the visit whose address starts with `url`, also of another origin. Call it before `open`. */
  answer(url: string, answer: VisitAnswer): Promise<void>;
}

/** How a visit opens a page. */
export interface VisitOptions {
  /** The width of the window in pixels: that of `--width`, or 1280. */
  width?: number;
  /**
   * `false` opens the page in a browser without script.
   *
   * @default true
   */
  script?: boolean;
  /**
   * `true` opens the page on a system that is set to dark.
   *
   * @default false
   */
  dark?: boolean;
  /** Texts put into `localStorage` before the first script of the page. */
  storage?: Readonly<Record<string, string>>;
  /** Texts put into `sessionStorage` before the first script of the page. */
  session?: Readonly<Record<string, string>>;
}

/** The answer that a visit gives in place of a server. */
export interface VisitAnswer {
  /**
   * The HTTP status, from 200 to 599, or `0` for a broken network.
   *
   * @default 200
   */
  status?: number;
  /** The body. What is not a text is sent as JSON. */
  body?: unknown;
  /**
   * The content type.
   *
   * @default "application/json"
   */
  type?: string;
}

/** An element of the page: its whole accessible name, such as the text of a button or the label of a field. `role` narrows it, and `css` takes a selector. */
export type VisitTarget = string | { readonly name: string; readonly role?: string } | { readonly css: string };

/**
 * A page that a visit has opened. Write `await` before every call: each waits until the page shows its result.
 *
 * More: `npx statosphere guide browser`.
 */
export interface VisitPage {
  /** Clicks an element, after scrolling to it. */
  click(target: VisitTarget): Promise<void>;
  /** Moves the mouse over an element, after scrolling to it. */
  hover(target: VisitTarget): Promise<void>;
  /** Puts the focus on an element, after scrolling to it. */
  focus(target: VisitTarget): Promise<void>;
  /** Replaces the text of a field, chooses an option by its value or text, or sets a date, a range or a colour. A checkbox is clicked instead. */
  fill(target: VisitTarget, value: string | number): Promise<void>;
  /** Presses a key on what has the focus: `"Escape"`, `"Shift+Tab"`, `"a"`. */
  press(key: string): Promise<void>;
  /** Types a text into what has the focus. */
  type(text: string): Promise<void>;
  /** The visible text of the element that the selector finds, or of the page. */
  text(css?: string): Promise<string>;
  /** Runs a function in the page and gives its result. It sees nothing of your file, so pass values as arguments. Arguments and result are JSON. */
  run<Args extends readonly unknown[], Result>(fn: (...args: Args) => Result, ...args: Args): Promise<Awaited<Result>>;
  /** Repeats a function in the page until it gives a true value, for at most 5 seconds. */
  until<Args extends readonly unknown[], Result>(fn: (...args: Args) => Result, ...args: Args): Promise<Awaited<Result>>;
  /** Opens another address in this page. */
  go(path: string): Promise<void>;
  /** Loads the page again. */
  reload(): Promise<void>;
  /** Goes back to the page before. */
  back(): Promise<void>;
  /** The script files requested so far. Compare them before and after a click to see what loads late. */
  scripts(): string[];
  /** Takes a picture of the whole page and gives the path of its file. */
  picture(name?: string): Promise<string>;
}
