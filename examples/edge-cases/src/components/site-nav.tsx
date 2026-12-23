const pages = [
  { href: "/", label: "Markup" },
  { href: "/controls/", label: "Controls" },
  { href: "/events/", label: "Events" },
  { href: "/lists/", label: "Lists" },
];

export function SiteNav() {
  return (
    <nav aria-label="Site">
      {pages.map(({ href, label }) => (
        <a href={href}>{label}</a>
      ))}
    </nav>
  );
}
