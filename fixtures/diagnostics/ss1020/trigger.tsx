import * as React from "react";
import { memo, Suspense, useCallback, useEffect, useRef, useState } from "react";

const Row = memo(({ text }: { text: string }) => <li>{text}</li>);

export function Todo() {
  const [items, setItems] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const add = useCallback(() => {
    setItems([...items, input.current.value]);
  }, [items]);
  const longest = React.useMemo(() => Math.max(...items.map((item) => item.length)), [items]);
  useEffect(() => {
    document.title = `${items.length} items`;
  }, [items]);
  useLayoutEffect(() => {
    input.current.focus();
  }, []);
  return (
    <Suspense fallback={null}>
      <input ref={input} />
      <button onClick={add}>Add {longest}</button>
      <ul>{items.map((item) => <Row text={item} onClick={() => setItems(items.filter((other) => other !== item))} />)}</ul>
    </Suspense>
  );
}
