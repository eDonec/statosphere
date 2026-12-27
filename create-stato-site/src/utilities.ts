const press = "motion-safe:transition motion-safe:active:scale-96";
const button = `cursor-pointer rounded-sm border border-edge bg-ground px-4 py-2 font-semibold text-ink no-underline ${press} hover:bg-lifted disabled:cursor-default disabled:opacity-50`;
const panel = "relative flex flex-col rounded-sm border border-line bg-raised p-5 motion-safe:settle";
const input = "max-w-full rounded-sm border border-edge bg-ground px-3 py-2";

const utilities: Readonly<Record<string, string>> = {
  page: "flex min-h-screen flex-col bg-ground font-sans leading-relaxed text-ink",
  bar: "mx-auto flex w-[min(100%-2.5rem,61.5rem)] flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-5",
  brand: "font-bold",
  nav: "flex flex-wrap gap-5",
  "nav-link": "text-quiet hover:text-ink motion-safe:transition",
  main: "mx-auto w-[min(100%-2.5rem,61.5rem)] flex-1 py-5",
  footer: "mx-auto w-[min(100%-2.5rem,61.5rem)] border-t border-line py-5 text-sm text-quiet",
  hero: "hero-squares pt-24 pb-10 sm:pb-24 lg:pt-32 motion-safe:rise-children",
  title: "mb-4 max-w-[18ch] text-4xl leading-none font-semibold tracking-tight sm:text-6xl",
  lead: "mb-6 max-w-xl text-lg text-quiet",
  actions: "mt-6 flex flex-wrap gap-3",
  button,
  "button-main": `rounded-sm border border-ink bg-ink px-4 py-2 font-semibold text-ground ${press} hover:opacity-85`,
  code: "rounded-sm bg-lifted px-1.5 py-0.5 text-[0.9em] text-ink",
  section: "py-8",
  heading: "mb-5 text-2xl font-semibold",
  grid: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-4",
  card: `${panel} card-squares hover:border-edge motion-safe:transition`,
  panel,
  "card-title": "mb-1 text-lg font-semibold",
  "card-link": "after:absolute after:inset-0",
  "card-text": "text-quiet",
  stepper: "group mt-auto flex items-center gap-3 pt-4",
  converter: "mt-auto flex flex-wrap items-center gap-3 pt-4",
  live: "min-w-10 rounded-sm bg-live px-2.5 py-0.5 text-center font-bold text-on-live tabular-nums motion-safe:transition motion-safe:group-has-[button:active]:scale-115",
  label: "flex flex-wrap items-center gap-2",
  input: `w-56 ${input}`,
  "input-short": `w-24 ${input}`,
  finder: "",
  "finder-bar": "mb-4 flex flex-wrap items-center gap-4",
  rows: "",
  row: "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-3 motion-safe:settle",
  "row-link": "font-semibold underline",
  muted: "text-quiet",
  prose: "max-w-2xl py-8",
  paragraph: "mt-5",
};

export function toTailwind(source: string): string {
  return source
    .replace(/^import "\.\/[\w-]+\.css";\n\n?/gm, "")
    .replace(/ class="([^"]+)"/g, (_, name: string) => {
      const classes = utilities[name];
      if (classes === undefined) throw new Error(`The class ${name} has no utilities.`);
      return classes === "" ? "" : ` class="${classes}"`;
    });
}
