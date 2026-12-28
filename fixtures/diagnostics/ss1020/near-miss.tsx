import type { useEffect } from "react";
import { type useState, version } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Hooks = [typeof useEffect, typeof useState];

function useMemo(text: string): string {
  return text.trim();
}

export function Todo({ hooks }: { hooks?: Hooks }) {
  let items = $state<string[]>([]);
  const input = $ref<HTMLInputElement>();
  const label = useMemo(` ${version} `);
  const badge = String(renderToStaticMarkup(null));
  $effect(() => {
    document.title = `${items.length} items`;
  });
  return (
    <div title={hooks === undefined ? label : badge}>
      <input ref={input} />
      <button onClick={() => (items = [...items, input.value])}>Add</button>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}
