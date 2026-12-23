import type { LayoutProps } from "statosphere";
import "../site.css";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>StatoSphere • TodoMVC</title>
      </head>
      <body>{children}</body>
    </html>
  );
}
