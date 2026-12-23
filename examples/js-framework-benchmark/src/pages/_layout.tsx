import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>StatoSphere-"keyed"</title>
        <link href="../../../../css/currentStyle.css" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
