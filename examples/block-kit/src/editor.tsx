import { blocks } from "./blocks";
import type { BlockType } from "./content";
import { Theme } from "./theme";
import "./page.css";

type Block = (props: Record<string, unknown>) => JSX.Element;

interface Props {
  type: BlockType;
  theme: "light" | "dark";
  props: Record<string, unknown>;
}

export function Preview({ type, theme, props }: Props) {
  const Tag = blocks[type] as unknown as Block;
  return (
    <Theme.Provider value={theme}>
      <Tag {...props} />
    </Theme.Provider>
  );
}
