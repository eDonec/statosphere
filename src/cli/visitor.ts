export interface Visitor {
  open(path: string, options?: VisitOptions): Promise<VisitPage>;
  answer(url: string, answer: VisitAnswer): Promise<void>;
}

export interface VisitOptions {
  width?: number;
  script?: boolean;
  dark?: boolean;
  storage?: Readonly<Record<string, string>>;
  session?: Readonly<Record<string, string>>;
}

export interface VisitAnswer {
  status?: number;
  body?: unknown;
  type?: string;
}

export type VisitTarget = string | { readonly name: string; readonly role?: string } | { readonly css: string };

export interface VisitPage {
  click(target: VisitTarget): Promise<void>;
  hover(target: VisitTarget): Promise<void>;
  focus(target: VisitTarget): Promise<void>;
  fill(target: VisitTarget, value: string | number): Promise<void>;
  press(key: string): Promise<void>;
  type(text: string): Promise<void>;
  text(css?: string): Promise<string>;
  run<Args extends readonly unknown[], Result>(fn: (...args: Args) => Result, ...args: Args): Promise<Awaited<Result>>;
  until<Args extends readonly unknown[], Result>(fn: (...args: Args) => Result, ...args: Args): Promise<Awaited<Result>>;
  go(path: string): Promise<void>;
  reload(): Promise<void>;
  back(): Promise<void>;
  scripts(): string[];
  picture(name?: string): Promise<string>;
}
