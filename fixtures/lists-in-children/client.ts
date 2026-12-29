import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
export function $Emails($root) {
  let emails = [1];
  let open = true;
  let $dirty = 0;
  const $l4 = [];
  const $t1 = $root.querySelectorAll("[data-t=jeif1]");
  const $k3 = [...$root.querySelectorAll("[data-r=jeif3]")].map(($e3) => {
    const $t3 = document.createElement("template");
    let $on3 = true;
    const $t4 = $e3.querySelector("[data-t=jeif4]");
    $l4.push($t4);
    return ($mask) => {
      let $m3 = $mask;
      if ($mask & 2) {
        if (!!(open) !== $on3) {
          $m3 = -1;
          ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
        }
      }
      if ($on3) {
        if ($m3 & 1) $list4.get($t4)(0);
      }
    };
  });
  const $k1 = (email) => email;
  const $fill1 = ($row, $key) => {
    $row.setAttribute("data-k", $key);
    let $v0 = $row;
    return (email) => {
      if ($v0 !== ($v0 = email)) $text($row, $v0);
    };
  };
  const $list1 = new Map(Array.from($t1, ($t) => [$t, $reconcile($t, () => emails, $k1, $fill1)]));
  const $at1 = ($el) => {
    const $key = $el.closest("[data-k]").dataset.k;
    let $it;
    emails.some(($x, $n) => `${$k1($x, $n)}` === $key && ($it = [$x, $n]));
    return $it;
  };
  const $c4 = Array.from($l4, ($t) => [$t, [...$t.content.children]]);
  const $k4 = (email) => {
    const $n = (email > 1) ? 0 : 1;
    $c4.forEach(([$t, $s]) => $t.content.prepend($s[$n]));
    return `${$n}:${(email)}`;
  };
  const $fill4_0 = ($row) => {
    let $v0 = $row;
    return (email) => {
      if ($v0 !== ($v0 = email)) $text($row, $v0);
    };
  };
  const $fill4_1 = ($row) => {
    return (email) => {
    };
  };
  const $fill4 = ($row, $key) => [$fill4_0, $fill4_1][parseInt($key)]($row, $key);
  const $list4 = new Map(Array.from($l4, ($t) => [$t, $reconcile($t, () => emails, $k4, $fill4)]));
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) $t1.forEach(($t) => $list1.get($t)(0));
    $k3.forEach(($run) => $run($mask));
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if ($ev.target.closest("[data-r=jeif0]")) {
      (($dirty |= 1, emails = [...emails, emails.length + 1]));
      $flush();
    } else if (($hit = $ev.target.closest("[data-r=jeif2]"))) {
      const $it = $at1($hit);
      if ($it) {
        let [email] = $it;
        (($dirty |= 2, open = email > 1));
        $flush();
      }
    }
  });
}

export function $People($root) {
  const [people, $o1] = JSON.parse($root.dataset.p);
  let min = 0;
  const $e1 = $root.querySelectorAll("[data-r=jmko1]");
  const $flush = () => {
    new Set([...$e1].map(($el) => $el.parentNode)).forEach(($p) => {
      const $r1 = [...$e1].filter(($el) => $el.parentNode === $p);
      const $in1 = new Set(people.filter((person) => person.age > min).map(($i) => $r1[$o1[people.indexOf($i)]]));
      let $at1 = $r1[0]?.parentNode.firstElementChild;
      $r1.forEach(($el) => ($el.hidden = !$in1.has($el)));
      $in1.forEach(($el) => {
        while (!$in1.has($at1)) $at1 = $at1.nextElementSibling;
        if ($el !== $at1) $at1.before($el);
        $in1.delete($el);
      });
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=jmko0]");
    if ($hit) {
      (min += 1);
      $flush();
    }
  });
}
