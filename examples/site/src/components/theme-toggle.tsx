import { theme } from "../stores/theme";

export function ThemeToggle() {
  return (
    <button type="button" class="theme-toggle" aria-pressed={theme.mode === "dark"} onClick={() => (theme.mode = theme.mode === "dark" ? "light" : "dark")}>
      Dark theme
    </button>
  );
}
