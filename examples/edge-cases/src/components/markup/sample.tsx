import type { Hostile } from "../../lib/hostile";

export function Sample({ name, text }: Hostile) {
  return (
    <article id={name}>
      <p class="text">{text}</p>
      <p class="attribute" title={text}></p>
      <pre>{text}</pre>
      <textarea class="value" aria-label="Value" value={text} />
      <textarea class="children" aria-label="Children">{text}</textarea>
      <input aria-label="Input" value={text} />
      <select aria-label="Select" value={text}>
        <option value="other">Other</option>
        <option value={text}>Same</option>
      </select>
    </article>
  );
}
