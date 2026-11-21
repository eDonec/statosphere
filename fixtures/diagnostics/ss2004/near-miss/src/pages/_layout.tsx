import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head></head>
      <body>{children}</body>
    </html>
  );
}
