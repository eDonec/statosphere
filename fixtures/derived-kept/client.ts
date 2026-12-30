const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

export function $Calendar($root) {
  let first = 1;
  let chosen = 3;
  let open = false;
  let $dirty = 0;
  let $c_days;
  const $d_days = () => ($c_days ||= [month(first, chosen)])[0];
  const $d_next = () => (first + 1);
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelector("[data-r=kzdx0]");
  const $e1 = $root.querySelector("[data-r=kzdx1]");
  const $e2 = $root.querySelectorAll("[data-r=kzdx2]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 3) $c_days = 0;
    if ($mask & 1) {
      $text($e0, $d_next());
    }
    if ($mask & 4) {
      $text($e1, open ? "Hide" : "Show");
    }
    if ($mask & 3) {
      $e2.forEach(($el) => {
        const i = +$el.dataset.v;
        $el.ariaLabel = $d_days()[i]!.text;
        { const $u = $d_days()[i]!.on || undefined; ($u ?? false) === false ? $el.removeAttribute("data-on") : $el.setAttribute("data-on", $u === true ? "" : $u); }
        $text($el, $d_days()[i]!.text);
      });
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=kzdx" + $n + "]");
    let $hit;
    if ($in(0)) {
      (($dirty |= 1, first = $d_next()));
      $flush();
    } else if ($in(1)) {
      (($dirty |= 4, open = !open));
      $flush();
    } else if (($hit = $in(2))) {
      const i = +$hit.dataset.v;
      try {
        ($dirty |= 2, chosen = i); document.title = $d_days($c_days = 0)[i]!.text;
      } finally {
        $flush();
      }
    }
  });
}

export function $Count($root) {
  const [limit] = JSON.parse($root.dataset.p);
  let n = 0;
  let $dirty = 0;
  let $c_words;
  const $d_words = () => ($c_words ||= [`${n} of ${limit}`.split(" ")])[0];
  const word = (at: number) => $d_words($dirty & 1 && ($c_words = 0))[at] ?? "";
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $one = ($n) => $root.querySelector("[data-r=qttd" + $n + "]");
  const $e0 = $one(0);
  const $e1 = $one(1);
  const $e2 = $one(2);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    $c_words = 0;
    if ($mask & 1) {
      $text($e0, word(0));
      $text($e1, word(1));
      $text($e2, word(2));
    }
  };
  $root.addEventListener("click", () => {
    try {
      ($dirty |= 1, n += 1); document.title = word(0);
    } finally {
      $flush();
    }
  });
}

export function $Chosen($root) {
  let ids = [1];
  let text = "";
  let $c_known;
  const $d_known = () => ($c_known ||= [new Set(ids)])[0];
  const $flush = () => {
    $c_known = 0;
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = [1, 2, 3].filter((id) => $d_known().has(id)).join(text);
  };
  $root.addEventListener("click", () => {
    (ids = [...ids, ids.length + 1]);
    $flush();
  });
  $root.addEventListener("keydown", (event) => {
    (text = event.key);
    $flush();
  });
}

export function $Twice($root) {
  let n = 0;
  const $d_text = () => (String(n));
  const $flush = () => {
    $root.setAttribute("title", $d_text());
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = $d_text();
  };
  $root.addEventListener("click", () => {
    (n += 1);
    $flush();
  });
}
