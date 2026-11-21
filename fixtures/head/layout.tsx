import { Head, type LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="generator" content="statosphere" />
      </head>
      <body>
        <Head>
          <title>Site</title>
          <meta name="description" content="The site" />
        </Head>
        {children}
      </body>
    </html>
  );
}
