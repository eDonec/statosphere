import type { LayoutProps } from "statosphere";
import { SavedCount } from "../components/saved-count";
import "../styles.css";

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" />
      </head>
      <body class="page">
        <header class="bar">
          <a class="brand" href="/">__TITLE__</a>
          <nav class="nav" aria-label="Main">
            <a class="nav-link" href="/notes/">Notes</a>
            <a class="nav-link" href="/about/">About</a>
            <SavedCount />
          </nav>
        </header>
        <main class="main">{children}</main>
        <footer class="footer">Built with StatoSphere.</footer>
      </body>
    </html>
  );
}
