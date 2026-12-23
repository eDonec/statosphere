import type { LayoutProps } from "statosphere";
import { Footer, Site } from "../components/footer.tsx";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <Site.Provider value={{ copyright: "Statosphere" }}>
          {children}
          <Footer />
        </Site.Provider>
      </body>
    </html>
  );
}
