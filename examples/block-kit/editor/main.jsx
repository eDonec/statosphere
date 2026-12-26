import { StrictMode, useMemo, useReducer, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import library from "statosphere-example-block-kit/stato-library.json";
import start from "../content/index.json";
import { assets, Blocks } from "./block.jsx";
import { edit, find, withKeys, withoutKeys } from "./content.js";

const first = { ...start, theme: start.theme ?? "light", blocks: start.blocks.map(withKeys) };

const changes = {
  write: (page, { key, name, value }) => ({ ...page, blocks: edit(page.blocks, (nodes) => nodes.map((node) => (node.key === key && node.props[name] !== value ? { ...node, props: { ...node.props, [name]: value } } : node))) }),
  remove: (page, { key }) => ({ ...page, blocks: edit(page.blocks, (nodes) => (nodes.some((node) => node.key === key) ? nodes.filter((node) => node.key !== key) : nodes)) }),
  move: (page, { key, by }) => ({
    ...page,
    blocks: edit(page.blocks, (nodes) => {
      const at = nodes.findIndex((node) => node.key === key);
      if (at === -1 || nodes[at + by] === undefined) return nodes;
      const next = nodes.toSpliced(at, 1);
      return next.toSpliced(at + by, 0, nodes[at]);
    }),
  }),
  theme: (page) => ({ ...page, theme: page.theme === "light" ? "dark" : "light" }),
};

function history({ past, page, future }, action) {
  if (action.type === "undo") return past.length === 0 ? { past, page, future } : { past: past.slice(0, -1), page: past.at(-1), future: [page, ...future] };
  if (action.type === "redo") return future.length === 0 ? { past, page, future } : { past: [...past, page], page: future[0], future: future.slice(1) };
  return { past: [...past, page], page: changes[action.type](page, action), future: [] };
}

function Panel({ node, write }) {
  return Object.entries(node.props).map(([name, value]) =>
    typeof value === "string" || typeof value === "number" ? (
      <label key={name}>
        {name} <input type={typeof value === "number" ? "number" : "text"} value={value} onChange={(event) => write(node.key, name, typeof value === "number" ? Number(event.target.value) : event.target.value)} />
      </label>
    ) : null,
  );
}

function Editor() {
  const [{ past, page, future }, act] = useReducer(history, { past: [], page: first, future: [] });
  const [selected, select] = useState();
  const [canvas, setCanvas] = useState();
  const write = (key, name, value) => act({ type: "write", key, name, value });
  const editor = useMemo(() => ({ selected, write }), [selected]);
  const node = selected === undefined ? undefined : find(page.blocks, selected);
  if (canvas !== undefined) canvas.documentElement.dataset.theme = page.theme;
  globalThis.content = () => ({ ...page, blocks: page.blocks.map(withoutKeys) });
  return (
    <>
      <nav aria-label="Edit">
        <button type="button" disabled={past.length === 0} onClick={() => act({ type: "undo" })}>Undo</button>
        <button type="button" disabled={future.length === 0} onClick={() => act({ type: "redo" })}>Redo</button>
        <button type="button" onClick={() => act({ type: "theme" })}>Theme</button>
        <button type="button" disabled={node === undefined} onClick={() => act({ type: "move", key: selected, by: -1 })}>Up</button>
        <button type="button" disabled={node === undefined} onClick={() => act({ type: "move", key: selected, by: 1 })}>Down</button>
        <button type="button" disabled={node === undefined} onClick={() => act({ type: "remove", key: selected })}>Remove</button>
      </nav>
      <form aria-label="Props">{node !== undefined && <Panel node={node} write={write} />}</form>
      <iframe title="Canvas" src="canvas.html" onLoad={(event) => setCanvas(event.currentTarget.contentDocument)} />
      {canvas !== undefined && createPortal(library.stylesheets.map((file) => <link key={file} rel="stylesheet" href={assets + file} />), canvas.head)}
      {canvas !== undefined && createPortal(<main onPointerDown={(event) => select(event.target.closest("[data-key]")?.dataset.key)}><Blocks nodes={page.blocks} theme={page.theme} editor={editor} /></main>, canvas.body)}
    </>
  );
}

createRoot(document.querySelector("#editor")).render(<StrictMode><Editor /></StrictMode>);
