import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Preview } from "statosphere-example-block-kit/editor";
import library from "statosphere-example-block-kit/stato-library.json";
import { hole, mount } from "statosphere/mount";
import { texts } from "./content.js";

export const assets = new URL("_blocks/", location.href).pathname;

function propsOf({ type, props, slots }) {
  const written = (texts[type] ?? []).map((name) => [name, hole(name, { tag: "span" })]);
  const { children, ...named } = slots;
  const places = Object.keys(named).map((name) => [name, ({ class: classes }) => hole(name, { class: classes })]);
  return { ...props, ...Object.fromEntries([...written, ...places]), ...(children === undefined ? {} : { children: hole("children") }) };
}

function useMount(element, props) {
  const [holes, setHoles] = useState(new Map());
  const mounting = useRef();
  const latest = useRef(props);
  latest.current = props;
  useLayoutEffect(() => {
    const started = mount(library, element.current, Preview, latest.current, { assets, onHoles: setHoles });
    started.catch(reportError);
    mounting.current = started;
    return () => void started.then((mounted) => mounted.dispose(), () => {});
  }, [element]);
  useEffect(() => {
    mounting.current.then((mounted) => mounted.update(props)).catch(reportError);
  }, [props]);
  return holes;
}

function Text({ value, onChange }) {
  const field = useRef();
  useLayoutEffect(() => {
    if (field.current.textContent !== value) field.current.textContent = value;
  }, [value]);
  return <span ref={field} data-editor="text" contentEditable="plaintext-only" suppressContentEditableWarning onInput={(event) => onChange(event.currentTarget.textContent)} />;
}

function Block({ node, theme, editor }) {
  const element = useRef();
  const holes = useMount(element, useMemo(() => ({ type: node.type, theme, props: propsOf(node) }), [node, theme]));
  return (
    <>
      <div ref={element} data-editor="block" data-key={node.key} data-selected={editor.selected === node.key || undefined} />
      {[...holes].map(([name, place]) =>
        createPortal(
          Object.hasOwn(node.slots, name) ? <Blocks nodes={node.slots[name]} theme={theme} editor={editor} /> : <Text value={node.props[name]} onChange={(text) => editor.write(node.key, name, text)} />,
          place,
          name,
        ),
      )}
    </>
  );
}

export const Blocks = ({ nodes, theme, editor }) => nodes.map((node) => <Block key={node.key} node={node} theme={theme} editor={editor} />);
