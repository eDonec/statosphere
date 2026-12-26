export const texts = { Card: ["title"], Heading: ["text"], Hero: ["title"], Text: ["text"] };
export const slots = { Card: ["children"], Section: ["children"], Split: ["start", "end"] };

let last = 0;

export const withKeys = (node) => ({
  key: `b${(last += 1)}`,
  type: node.type,
  props: node.props ?? {},
  slots: Object.fromEntries((slots[node.type] ?? []).map((name) => [name, ((name === "children" ? node.children : node.slots?.[name]) ?? []).map(withKeys)])),
});

export const withoutKeys = ({ type, props, slots: { children, ...named } }) => ({
  type,
  props,
  ...(children === undefined ? {} : { children: children.map(withoutKeys) }),
  ...(Object.keys(named).length === 0 ? {} : { slots: Object.fromEntries(Object.entries(named).map(([name, nodes]) => [name, nodes.map(withoutKeys)])) }),
});

// Runs `change` on every list of blocks. What it leaves alone stays the same object.
export function edit(nodes, change) {
  const next = change(nodes).map((node) => {
    const held = Object.entries(node.slots).map(([name, inside]) => [name, edit(inside, change)]);
    return held.every(([name, inside]) => inside === node.slots[name]) ? node : { ...node, slots: Object.fromEntries(held) };
  });
  return next.length === nodes.length && next.every((node, index) => node === nodes[index]) ? nodes : next;
}

export const find = (nodes, key) => {
  for (const node of nodes) {
    const found = node.key === key ? node : find(Object.values(node.slots).flat(), key);
    if (found !== undefined) return found;
  }
  return undefined;
};
