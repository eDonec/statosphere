import { Head } from "statosphere";
import type { Content } from "./content";
import "./page.css";
import { renderBlock } from "./render-blocks";
import { Theme } from "./theme";

export function Page({ content }: { content: Content }) {
  const { lang, title, description, theme = "light", blocks } = content;
  return (
    <html lang={lang} data-theme={theme}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <Head>
          <title>{title}</title>
          {description && <meta name="description" content={description} />}
        </Head>
        <Theme.Provider value={theme}>
          <main>{blocks.map(renderBlock)}</main>
        </Theme.Provider>
      </body>
    </html>
  );
}
