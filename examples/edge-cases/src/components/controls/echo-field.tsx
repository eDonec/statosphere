export function EchoField() {
  let text = $state("hello world");
  return (
    <label class="echo-field">
      Text
      <input value={text} onInput={(e) => (text = e.currentTarget.value)} />
      <output>{text}</output>
    </label>
  );
}
