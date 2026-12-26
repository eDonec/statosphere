import type { blocks } from "./blocks";

export type BlockType = keyof typeof blocks;

export interface BlockNode {
  type: BlockType;
  props?: Readonly<Record<string, unknown>>;
  children?: readonly BlockNode[];
  slots?: Readonly<Record<string, readonly BlockNode[]>>;
}

export interface Content {
  lang: string;
  title: string;
  description?: string;
  theme?: "light" | "dark";
  blocks: readonly BlockNode[];
}
