import { Puck } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { Preview } from "statosphere-example-block-kit/editor";
import library from "statosphere-example-block-kit/stato-library.json";
import { hole, mount } from "statosphere/mount";

const assets = "/_blocks/";

function Host({ type, given, filled }) {
  const element = useRef();
  const mounting = useRef();
  const [holes, setHoles] = useState(new Map());
  const text = JSON.stringify(given);
  const props = useMemo(() => ({ type, theme: "light", props: { ...given, ...Object.fromEntries(Object.keys(filled).map((name) => [name, hole(name, { tag: name === "children" ? "div" : "span" })])) } }), [type, text]);
  const latest = useRef(props);
  latest.current = props;
  useLayoutEffect(() => {
    const started = mount(library, element.current, Preview, latest.current, { assets, onHoles: setHoles });
    mounting.current = started;
    return () => void started.then((mounted) => mounted.dispose(), reportError);
  }, []);
  useEffect(() => {
    mounting.current.then((mounted) => mounted.update(props)).catch(reportError);
  }, [props]);
  return (
    <>
      <div ref={element} data-block={type} />
      {[...holes].map(([name, place]) => createPortal(filled[name], place, name))}
    </>
  );
}

const inline = { type: "text", contentEditable: true };
const config = {
  components: {
    Card: {
      fields: { title: inline, children: { type: "slot" }, label: { type: "text" } },
      defaultProps: { title: "Card", children: [], label: "" },
      render: ({ title, label, children: Children }) => <Host type="Card" given={{ "aria-label": label }} filled={{ title, children: <Children /> }} />,
    },
    Text: { fields: { text: inline }, defaultProps: { text: "Text" }, render: ({ text }) => <Host type="Text" given={{}} filled={{ text }} /> },
    Stepper: {
      fields: { label: { type: "text" }, max: { type: "number" } },
      defaultProps: { label: "Count", max: 9 },
      render: ({ label, max }) => <Host type="Stepper" given={{ label, max }} filled={{}} />,
    },
  },
};

const block = (type, id, props) => ({ type, props: { id, ...props } });
const data = {
  root: { props: {} },
  content: [
    block("Card", "card-1", { title: "Rye", label: "Rye bread", children: [block("Text", "text-1", { text: "Baked early" }), block("Stepper", "stepper-1", { label: "Loaves", max: 9 })] }),
    block("Stepper", "stepper-2", { label: "Buns", max: 9 }),
  ],
};

createRoot(document.querySelector("#editor")).render(<Puck config={config} data={data} onChange={(next) => (globalThis.data = next)} />);
