import { Head } from "statosphere";
import { Counter } from "./counter";
import "./page.css";
import { Text } from "./text";

const blocks = { Counter, Text };

export interface Block {
  type: keyof typeof blocks;
  props: Record<string, unknown>;
}

const show = ({ type, props }: Block) => {
  const Tag = blocks[type] as (props: Record<string, unknown>) => JSX.Element;
  return <Tag {...props} />;
};

export function Page({ title, content }: { title: string; content: readonly Block[] }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
      </head>
      <body>
        <Head>
          <title>{title}</title>
        </Head>
        <main>{content.map(show)}</main>
      </body>
    </html>
  );
}
