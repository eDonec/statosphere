export default function Page() {
  const on = true;
  const off = false;
  const nothing = null;
  const missing = undefined;
  const text = "yes";
  const zero = 0;
  const word = "until-found";
  const unsafe = "javascript:alert(1)";
  const guide = "https://example.org/guide.pdf";
  return (
    <form>
      <input disabled />
      <input hidden={on} />
      <input hidden={off} />
      <input hidden={nothing} />
      <input hidden={missing} />
      <input hidden={text} />
      <input hidden={zero} />
      <p hidden="until-found">Found by a search</p>
      <p hidden={word}>Computed</p>
      <p {...{ hidden: word }}>Spread</p>
      <p hidden="yes">Any other word</p>
      <div aria-hidden={on} aria-expanded={off} aria-label={nothing} aria-describedby={missing} aria-roledescription={text}></div>
      <div data-on={on} data-off={off} data-none={nothing} data-missing={missing} data-text={text} data-zero={zero} data-empty></div>
      <div title={on} lang={off} dir={nothing} translate={missing} id={text} tabindex={zero}></div>
      <div draggable contenteditable={on} spellcheck={off} writingsuggestions={nothing}></div>
      <div {...{ draggable: off, contenteditable: on, spellcheck: missing }}></div>
      <p class="plain" style="color: red">Constant</p>
      <p class={["a", off && "b", ["c", nothing, ["d"]]]}>Array</p>
      <p class={{ active: on, hidden: off }}>Object</p>
      <p style={{ color: "blue", "--progress": 0.5 }}>Style object</p>
      <a href="/about/">Constant link</a>
      <a href="https://example.org/?a=1&amp;b=2" title='Fish &amp; "chips"'>External</a>
      <a href={unsafe}>Unsafe</a>
      <img src="data:image/png;base64,AAAA" alt="Pixel" />
      <object data={unsafe}></object>
      <object data={guide}></object>
      <div data={unsafe}></div>
    </form>
  );
}
