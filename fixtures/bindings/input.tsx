export function Bindings() {
  let n = $state(0);

  return (
    <div data-n={n} onClick={() => (n += 1)}>
      <p hidden={n > 0}>hidden</p>
      <button disabled={n > 1}>disabled</button>
      <div tabindex={n > 0 ? 0 : -1}>tabindex</div>
      <div aria-pressed={n > 0}>aria</div>
      <div aria-label={n > 0 ? "on" : undefined}>aria, general</div>
      <details open={n > 0}><summary>boolean attribute</summary></details>
      <p hidden={n > 0 || null}>boolean attribute, other</p>
      <p class={n > 0 ? "on" : "off"}>class</p>
      <p class={n > 0 ? "on" : undefined}>class, optional</p>
      <svg><circle class={n > 0 ? "on" : "off"} r="1" /></svg>
      <svg><circle class={n > 0 && "on"} r="1" /></svg>
      <p class={["tab", n > 0 && "on", n > 1 ? "two" : "one"]}>class array</p>
      <p class={{ on: n > 0 }}>class object</p>
      <p style={n > 0 ? "color: red" : ""}>style</p>
      <p style={n > 0 ? "color: red" : undefined}>style, optional</p>
      <p hidden={n > 0 && "until-found"}>hidden, with its word</p>
      <p style={{ "--n": n, color: n > 0 ? "red" : undefined, margin: 0 }}>style object</p>
      <p data-on={n > 0}>data, boolean</p>
      <p data-count={n}>data, number</p>
      <p data-maybe={n > 0 ? "y" : null}>data, general</p>
      <p title={n > 0 ? "a" : "b"}>other name, string</p>
      <output>{n}</output>
      <p contenteditable>{n}</p>
      <a href={n > 0 ? "/on/" : "/off/"}>URL, string</a>
      <img src={n > 0 ? "/on.png" : "/off.png"} alt="URL, media" />
      <a href={n > 0 ? "/on/" : null}>URL, general</a>
    </div>
  );
}

export default function Page() {
  return <Bindings />;
}
