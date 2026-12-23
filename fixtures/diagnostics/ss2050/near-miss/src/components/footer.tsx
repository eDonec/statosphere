export const Site = $context<{ copyright: string }>();
export const Year = $context(2026);

export function Footer() {
  const { copyright } = $use(Site);
  const year = $use(Year);
  return (
    <footer>
      {copyright} {year}
    </footer>
  );
}
