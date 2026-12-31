import { push as $push, receive as $receive } from "stato:helper/props";
const month = (first: number, chosen: number): Day[] => Array.from({ length: 4 }, (_, i) => ({ text: `${first + i}`, on: chosen === i }));

export function $Cell($root) {
  $receive($root, ([day]) => {
    $root.className = day.on ? "on" : "";
    ($root.childNodes[1] || $root.querySelector("br") ? $root : $root.lastChild || $root).textContent = day.text;
  });
  $root.addEventListener("click", ($ev) => {
    $root.$given?.onPick?.($ev);
  });
}

export function $Calendar($root) {
  let first = 1;
  let chosen = 3;
  let $dirty = 0;
  let $busy;
  let $c_days;
  const $d_days = () => ($c_days ||= [month(first, chosen)])[0];
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $e0 = $root.querySelectorAll("[data-o=kzdx0]");
  const $e1 = $root.querySelectorAll("[data-o=kzdx1]");
  const $e2 = $root.querySelectorAll("[data-r=kzdx2]");
  const $e3 = $root.querySelectorAll("[data-r=kzdx3]");
  const $k4 = [...$root.querySelectorAll("[data-r=kzdx4],[data-t=kzdx4]")].map(($f4) => {
    let $on4 = !$f4.dataset.t;
    const $e4 = $on4 ? $f4 : $f4.content.firstElementChild;
    const $t4 = $on4 ? document.createElement("template") : $f4;
    const i = +$e4.dataset.i;
    return () => {
      const day = $d_days($dirty & 3 && ($c_days = 0))[i + 2]!;
      const { text, on } = day;
      if (!!(on) !== $on4) ($on4 = !$on4) ? $t4.replaceWith($e4) : $e4.replaceWith($t4);
      if ($on4) {
        $text($e4, text);
      }
    };
  });
  const $flush = ($v) => {
    if ($busy) return $v;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        $c_days = 0;
        if ($mask & 3) {
          $e0.forEach(($el) => {
            const at = +$el.dataset.v;
            $push($el, [$d_days()[at]!]);
          });
          $e1.forEach(($el) => {
            const at = +$el.dataset.v;
            const day = $d_days($dirty & 3 && ($c_days = 0))[at]!;
            $push($el, [day]);
          });
          $e2.forEach(($el) => {
            const i = +$el.dataset.i;
            const day = $d_days($dirty & 3 && ($c_days = 0))[i + 2]!;
            const { text, on } = day;
            { const $u = on || undefined; ($u ?? false) === false ? $el.removeAttribute("data-on") : $el.setAttribute("data-on", $u === true ? "" : $u); }
          });
          $e3.forEach(($el) => {
            const i = +$el.dataset.i;
            const label = $el.dataset.v;
            const day = $d_days($dirty & 3 && ($c_days = 0))[i + 2]!;
            const { text, on } = day;
            $el.setAttribute("title", `${label} ${text}`);
            $text($el, text);
          });
        }
        if ($mask & 3) $k4.forEach(($run) => $run());
      } while ($dirty);
    } finally {
      $busy = 0;
    }
    return $v;
  };
  $e0.forEach(($el) => {
    const at = +$el.dataset.v;
    $el.$given = {
      onPick: () => $flush((($dirty |= 2, chosen = at))),
    };
  });
  $e1.forEach(($el) => {
    const at = +$el.dataset.v;
    $el.$given = {
      get onPick() { const day = $d_days($dirty & 3 && ($c_days = 0))[at]!;
 return () => { try { ($dirty |= 2, chosen = at); document.title = day.text; } finally { $flush(); } }; },
    };
  });
  $root.addEventListener("keydown", () => {
    (($dirty |= 1, first += 1));
    $flush();
  });
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=kzdx3]");
    if ($hit) {
      const i = +$hit.dataset.i;
      const day = $d_days($dirty & 3 && ($c_days = 0))[i + 2]!;
      try {
        ($dirty |= 2, chosen = i + 2); document.title = day.text;
      } finally {
        $flush();
      }
    }
  });
}

export function $People($root) {
  const [people, $o0] = JSON.parse($root.querySelector("[data-d]").textContent);
  let team = "";
  let chosen = 1;
  let $dirty = 0;
  const $e0 = $root.querySelectorAll("[data-r=jmko0]");
  const $e2 = $root.querySelectorAll("[data-r=jmko2]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) {
      const $in0 = new Set(people.filter((person) => person.team.name.includes(team)).map(($i) => $e0[$o0[people.indexOf($i)]]));
      let $at0 = $e0[0]?.parentNode.firstChild;
      $e0.forEach(($el) => ($el.hidden = !$in0.has($el)));
      $in0.forEach(($el) => {
        while (!$in0.has($at0)) $at0 = $at0.nextSibling;
        if ($el !== $at0) $at0.before($el);
        $in0.delete($el);
      });
    }
    if ($mask & 3) {
      $e0.forEach(($el) => {
        const [$p0_0, $p0_1] = JSON.parse($el.dataset.v);
        const same = $p0_0 === team;
        const mark = same ? "*" : `${$p0_1 === chosen}`;
        $el.className = mark;
      });
    }
    if ($mask & 1) {
      $e2.forEach(($el) => {
        const [$p2_0, $p2_1] = JSON.parse($el.dataset.v);
        const same = $p2_0 === team;
        $el.toggleAttribute("hidden", !!(!same));
      });
    }
    if ($mask & 3) {
      $e2.forEach(($el) => {
        const [$p2_0, $p2_1] = JSON.parse($el.dataset.v);
        const same = $p2_0 === team;
        const mark = same ? "*" : `${$p2_1 === chosen}`;
        ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = mark;
      });
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=jmko1]");
    if ($hit) {
      const [$p1_0, $p1_1] = JSON.parse($hit.dataset.v);
      const same = $p1_0 === team;
      try {
        ($dirty |= 1, team = same ? "" : $p1_0); ($dirty |= 2, chosen = $p1_1);
      } finally {
        $flush();
      }
    }
  });
}
