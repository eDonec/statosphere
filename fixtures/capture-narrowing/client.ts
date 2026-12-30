export function $Greeting($root) {
  const [labels] = JSON.parse($root.dataset.p);
  let lang = "en";
  const $flush = () => {
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = labels[lang];
  };
  $root.addEventListener("click", () => {
    (lang = lang === "en" ? "fr" : "en");
    $flush();
  });
}

export function $Cities($root) {
  const [cities, $o0] = JSON.parse([...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let age = 0;
  const $own = ($el) => $el.closest("[data-c=ktfs]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=ktfs0]")].filter($own);
  const $flush = () => {
    const $in0 = new Set(cities.filter((city) => city.mayor.age > age && city.tags.length > 0).map(($i) => $e0[$o0[cities.indexOf($i)]]));
    let $at0 = $e0[0]?.parentNode.firstChild;
    $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
    $in0.forEach(($el) => {
      while (!$in0.has($at0)) $at0 = $at0.nextSibling;
      if ($el !== $at0) $at0.before($el);
      $in0.delete($el);
    });
  };
  $root.addEventListener("click", () => {
    (age += 10);
    $flush();
  });
}

export function $Names($root) {
  const [names, $o1] = JSON.parse($root.querySelector("[data-d]").textContent);
  let query = "";
  const $e0 = $root.querySelector("[data-r=fduu0]");
  const $e1 = $root.querySelectorAll("[data-r=fduu1]");
  const $flush = () => {
    $e0.value = query;
    const $in1 = new Set(names.filter(({ last }) => last.includes(query)).map(($i) => $e1[$o1[names.indexOf($i)]]));
    let $at1 = $e1[0]?.parentNode.firstChild;
    $e1.forEach(($el) => ($el.hidden = !$in1.has($el)));
    $in1.forEach(($el) => {
      while (!$in1.has($at1)) $at1 = $at1.nextSibling;
      if ($el !== $at1) $at1.before($el);
      $in1.delete($el);
    });
  };
  const $sync = () => {
    if (query !== (query = $e0.value)) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $e0.addEventListener("input", (e) => {
    (query = e.currentTarget.value);
    $flush();
  });
}
