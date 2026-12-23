interface Line {
  id: string;
  quantity: number;
}

export const cart = $store(
  { lines: [] as Line[] },
  {
    persist: "local",
    key: "cart",
    version: 2,
    migrate: (old, version) => (version === 1 ? { lines: (old as { ids: string[] }).ids.map((id) => ({ id, quantity: 1 })) } : { lines: [] }),
  },
);

export const theme = $store({ mode: "light", dense: false }, { persist: "local", key: "theme", reflect: { mode: "data-theme", dense: "data-dense" } });

export function ThemeToggle() {
  return (
    <button type="button" aria-pressed={theme.mode === "dark"} onClick={() => (theme.mode = theme.mode === "dark" ? "light" : "dark")}>
      Dark
    </button>
  );
}

export function Clear() {
  return (
    <button type="button" onClick={() => (cart.lines = [])}>
      Clear
    </button>
  );
}

export default function Page() {
  return (
    <main>
      <ThemeToggle />
      <Clear />
    </main>
  );
}
