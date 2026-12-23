import type { LayoutProps } from "statosphere";
import { SiteNav } from "../components/site-nav";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>Edge cases</title>
      </head>
      <body>
        <SiteNav />
        <main>{children}</main>
      </body>
    </html>
  );
}
