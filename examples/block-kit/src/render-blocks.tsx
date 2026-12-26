import { blocks } from "./blocks";
import type { BlockNode } from "./content";

type Block = (props: Record<string, unknown>) => JSX.Element;
export type Slot = (props: { class?: string }) => JSX.Element;

export const renderBlock = (node: BlockNode): JSX.Element => {
  const Tag = blocks[node.type] as unknown as Block;
  const slots = Object.fromEntries(Object.entries(node.slots ?? {}).map(([name, nodes]) => [name, slotOf(nodes)]));
  return (
    <Tag {...node.props} {...slots}>
      {node.children?.map(renderBlock)}
    </Tag>
  );
};

const slotOf = (nodes: readonly BlockNode[]): Slot =>
  function Slot({ class: name }) {
    return <div class={name}>{nodes.map(renderBlock)}</div>;
  };
