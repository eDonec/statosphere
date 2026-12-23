import type { LayoutProps } from "statosphere";
import "../site.css";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <nav class="site-nav" aria-label="Site">
          <ul>
            <li><a href="/">Home</a></li>
            <li><a href="/about/">About</a></li>
            <li><a href="/media/">Media</a></li>
            <li><a href="/people/">People</a></li>
            <li><a href="/shop/">Shop</a></li>
            <li><a href="/configure/">Configure</a></li>
            <li><a href="/cart/">Cart</a></li>
            <li><a href="/blog/first-post/">First post</a></li>
            <li><a href="/blog/second-post/">Second post</a></li>
            <li><a href="/blog/third-post/">Third post</a></li>
          </ul>
        </nav>
        {children}
      </body>
    </html>
  );
}
