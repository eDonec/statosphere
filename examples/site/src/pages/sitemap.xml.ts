interface SitemapProps {
  routes: readonly { route: string; url: string; params: Record<string, string> }[];
  site: string;
}

export default function sitemap({ routes, site }: SitemapProps): string {
  const entries = routes.map((route) => `  <url><loc>${new URL(route.url, site).href}</loc></url>\n`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("")}</urlset>\n`;
}
