export const Site = $context<{ copyright: string }>();

export function Footer() {
  const { copyright } = $use(Site);
  return <footer>{copyright}</footer>;
}
