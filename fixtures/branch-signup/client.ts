export function $Signup($root) {
  let error = null;
  function submit(e: SubmitEvent) {
    e.preventDefault();
    error = $e0.value.includes("@") ? null : { message: `"${$e0.value}" is not an email address` };
  }
  const $e0 = $root.querySelector("[data-r=hego0]");
  const $t1 = $root.querySelector("[data-t=hego1]");
  const $e1 = $t1.content.firstElementChild;
  let $on1 = false;
  const $flush = () => {
    if (!!(error) !== $on1) ($on1 = !$on1) ? $t1.replaceWith($e1) : $e1.replaceWith($t1);
    if ($on1) {
      ($e1.childNodes[1] || $e1.querySelector("br") ? $e1 : $e1.lastChild || $e1).textContent = error.message;
    }
  };
  $root.addEventListener("submit", ($ev) => {
    submit($ev);
    $flush();
  });
}
