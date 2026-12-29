export function $People($root) {
  const [$p0, $o2] = JSON.parse($root.querySelector("[data-d]").textContent);
  let query = "";
  let by = "name";
  let page = 0;
  let $dirty = 0;
  let $c_shown;
  const $d_shown = () => ($c_shown ||= $p0.filter((p) => p.name.toLowerCase().includes(query)).toSorted((a, b) => a[by].localeCompare(b[by])));
  const $one = ($n) => $root.querySelector("[data-r=jmko" + $n + "]");
  const $e0 = $one(0);
  const $e2 = $root.querySelectorAll("[data-r=jmko2]");
  const $e3 = $one(3);
  const $e4 = $one(4);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    $c_shown = 0;
    if ($mask & 1) {
      $e0.value = query;
    }
    if ($mask & 7) {
      const $in2 = new Set(($d_shown().slice(page * 2, page * 2 + 2)).map(($i) => $e2[$o2[$p0.indexOf($i)]]));
      let $at2 = $e2[0]?.parentNode.firstChild;
      $e2.forEach(($el) => ($el.hidden = !$in2.has($el)));
      $in2.forEach(($el) => {
        while (!$in2.has($at2)) $at2 = $at2.nextSibling;
        if ($el !== $at2) $at2.before($el);
        $in2.delete($el);
      });
    }
    if ($mask & 2) {
      $e2.forEach(($el) => {
        const $p2_0 = $el.dataset.v;
        $el.className = [(by === "team" && $p2_0 === "Core") && "core"].filter(Boolean).join(" ");
      });
    }
    if ($mask & 3) {
      ($e3.childNodes[1] ? $e3 : $e3.lastChild || $e3).textContent = $d_shown().length;
    }
    if ($mask & 7) {
      $e4.disabled = (page + 1) * 2 >= $d_shown().length;
    }
  };
  const $sync = () => {
    if (query !== (query = $e0.value)) $dirty |= 1;
    if ($dirty) $flush();
  };
  $sync();
  addEventListener("pageshow", $sync);
  $e0.addEventListener("input", (e) => {
    ($dirty |= 1, query = e.currentTarget.value); ($dirty |= 4, page = 0);
    $flush();
  });
  $root.addEventListener("click", ($ev) => {
    const $in = ($n) => $ev.target.closest("[data-r=jmko" + $n + "]");
    let $hit;
    if ($in(1)) {
      (($dirty |= 2, by = "team"));
      $flush();
    } else if (($hit = $in(2))) {
      const i = +$hit.dataset.i;
      (($dirty |= 4, page = i));
      $flush();
    } else if ($in(4)) {
      (($dirty |= 4, page += 1));
      $flush();
    }
  });
}

export function $Rows($root) {
  const [people, $o0] = JSON.parse($root.querySelector("[data-d]").textContent);
  let down = false;
  const $e0 = $root.querySelectorAll("[data-r=rkjr0]");
  const $flush = () => {
    const $in0 = new Set(people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)).map(($i) => $e0[$o0[people.indexOf($i)]]));
    let $at0 = $e0[0]?.parentNode.firstChild;
    $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
    $in0.forEach(($el) => {
      while (!$in0.has($at0)) $at0 = $at0.nextSibling;
      if ($el !== $at0) $at0.before($el);
      $in0.delete($el);
    });
  };
  $root.addEventListener("click", () => {
    (down = !down);
    $flush();
  });
}

export function $Colours($root) {
  const [COLOURS, $o3] = JSON.parse($root.querySelector("[data-d]").textContent);
  let open = false;
  let last = false;
  let $dirty = 0;
  const $t2 = $root.querySelector("[data-t=ecne2]");
  const $e2 = $t2.content.firstElementChild;
  let $on2 = false;
  const $e3 = $e2.querySelectorAll("[data-r=ecne3]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m2 = $mask;
    if ($mask & 1) {
      if (!!(open) !== $on2) {
        $m2 = -1;
        ($on2 = !$on2) ? $t2.replaceWith($e2) : $e2.replaceWith($t2);
      }
    }
    if ($on2) {
      if ($m2 & 2) {
        const $in3 = new Set(COLOURS.slice(last ? 1 : 0).map(($i) => $e3[$o3[COLOURS.indexOf($i)]]));
        let $at3 = $e3[0]?.parentNode.firstChild;
        $e3.forEach(($el) => ($el.hidden = !$in3.has($el)));
        $in3.forEach(($el) => {
          while (!$in3.has($at3)) $at3 = $at3.nextSibling;
          if ($el !== $at3) $at3.before($el);
          $in3.delete($el);
        });
      }
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=ecne0]")) {
      (($dirty |= 1, open = !open));
      $flush();
    } else if ($hit.closest("[data-r=ecne1]")) {
      (($dirty |= 2, last = !last));
      $flush();
    }
  });
}

export function $Edits($root) {
  const [people, $o0] = JSON.parse($root.querySelector("[data-d]").textContent);
  let down = false;
  let edits = 0;
  let $dirty = 0;
  let $busy;
  const $e0 = $root.querySelectorAll("[data-r=yopg0]");
  const $e1 = $root.querySelectorAll("[data-r=yopg1]");
  const $e2 = $root.querySelector("[data-r=yopg2]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          const $in0 = new Set(people.toSorted((a, b) => (down ? b.id - a.id : a.id - b.id)).map(($i) => $e0[$o0[people.indexOf($i)]]));
          let $at0 = $e0[0]?.parentNode.firstChild;
          $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
          $in0.forEach(($el) => {
            while (!$in0.has($at0)) $at0 = $at0.nextSibling;
            if ($el !== $at0) $at0.before($el);
            $in0.delete($el);
          });
        }
        if ($mask & 2) {
          ($e2.childNodes[1] ? $e2 : $e2.lastChild || $e2).textContent = edits;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e1.forEach(($el) => $el.addEventListener("blur", () => {
    (($dirty |= 2, edits += 1));
    $flush();
  }));
  $root.addEventListener("keydown", ($ev) => {
    const $hit = $ev.target.closest("[data-r=yopg1]");
    if ($hit) {
      (($dirty |= 1, down = !down));
      $flush();
    }
  });
}

export function $Levels($root) {
  const [LEVELS, $p1, $o1, $o2] = JSON.parse($root.querySelector("[data-d]").textContent);
  let from = 1;
  const $e0 = $root.querySelector("[data-r=icqj0]");
  const $e1 = $root.querySelectorAll("[data-r=icqj1]");
  const $e2 = $root.querySelectorAll("[data-r=icqj2]");
  const $e3 = $root.querySelector("[data-r=icqj3]");
  const $flush = () => {
    const $in1 = new Set(LEVELS.filter((level) => LEVELS.indexOf(level) >= from).map(($i) => $e1[$o1[LEVELS.indexOf($i)]]));
    let $at1 = $e1[0]?.parentNode.firstChild;
    $e1.forEach(($el) => ($el.hidden = !$in1.has($el)));
    $in1.forEach(($el) => {
      while (!$in1.has($at1)) $at1 = $at1.nextSibling;
      if ($el !== $at1) $at1.before($el);
      $in1.delete($el);
    });
    const $in2 = new Set($p1?.slice(from)?.map(($i) => $e2[$o2[$p1?.indexOf($i)]]));
    let $at2 = $e2[0]?.parentNode.firstChild;
    $e2.forEach(($el) => ($el.hidden = !$in2.has($el)));
    $in2.forEach(($el) => {
      while (!$in2.has($at2)) $at2 = $at2.nextSibling;
      if ($el !== $at2) $at2.before($el);
      $in2.delete($el);
    });
    ($e3.childNodes[1] ? $e3 : $e3.lastChild || $e3).textContent = from;
  };
  $e0.addEventListener("click", () => {
    (from += 1);
    $flush();
  });
}
