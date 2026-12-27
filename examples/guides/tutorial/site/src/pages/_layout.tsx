import type { LayoutProps } from "statosphere";
import { WantedCount } from "../components/wanted-count";
import "../site.css";

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <header class="site-header">
          <a class="site-name" href="/">Fern Lane</a>
          <a href="/about/">About</a>
          <WantedCount />
        </header>
        <main>{children}</main>
        <footer class="site-footer">Fern Lane, open Tuesday to Saturday.</footer>
      </body>
    </html>
  );
}
