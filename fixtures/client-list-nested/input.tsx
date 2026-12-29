import type { Children } from "statosphere";

interface Part {
  id: string;
  code: boolean;
  text: string;
}

function Line({ children }: { children?: Children }) {
  const at = $ref<HTMLParagraphElement>();
  const name = $id();
  $effect(() => {
    at.focus();
    return () => at.blur();
  });
  return <p ref={at} id={name}>{children}</p>;
}

export function Thread({ first }: { first: { id: string; parts: Part[] }[] }) {
  let messages = $state(first);
  let picked = $state("");
  return (
    <div>
      <output>{picked}</output>
      {messages.map((message) => (
        <article key={message.id} onClick={() => (picked = message.id)}>
          {message.parts.map((part) =>
            part.code ? <pre key={part.id}>{part.text}</pre> : <div key={part.id} onClick={(event) => { event.stopPropagation(); picked = part.id; }}><Line>{part.text}</Line></div>,
          )}
        </article>
      ))}
      <button type="button" onClick={() => (messages = [])}>Clear</button>
    </div>
  );
}

export default function Page() {
  return <main><Thread first={[{ id: "a", parts: [{ id: "1", code: true, text: "x" }, { id: "2", code: false, text: "y" }] }]} /></main>;
}
