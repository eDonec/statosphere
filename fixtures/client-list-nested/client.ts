import { reconcile as $reconcile, text as $text } from "stato:helper/reconcile";
import { drop as $drop, fresh as $fresh } from "stato:helper/rows";
import { pause as $pause } from "stato:helper/pause";
export function $Line($root) {
  let $u0;
  const $run = () => {
    {
      $root.focus();
      $u0 = () => $root.blur();
    }
  };
  $run();
  $pause($root, ($on) => {
    if ($on) {
      $run();
    } else {
      $u0?.($u0 = undefined);
    }
  });
  $root.$end = () => {
    $u0?.($u0 = undefined);
  };
}

export function $Thread($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? [...$root.querySelectorAll("[data-d]")].at(-1).textContent);
  let messages = $p0;
  let picked = "";
  let $dirty = 0;
  const $e0 = $root.querySelector("[data-r=tdue0]");
  const $t1 = $root.querySelector("[data-t=tdue1]");
  const $k1 = (message) => message.id;
  let $n1 = 0;
  const $w1 = new Set();
  const $fill1 = ($row) => {
    $row.dataset.k ?? $fresh($row, ++$n1);
    $w1.add($row);
    let message;
    $row.addEventListener("click", () => {
      (($dirty |= 2, picked = message.id));
      $flush();
    });
    const $t3 = $row.querySelector("[data-t=tdue3]");
    const $c3 = [...$t3.content.children];
    const $k3 = (part) => {
      const $n = (part.code) ? 0 : 1;
      $t3.content.prepend($c3[$n]);
      return `${$n}:${(part.id)}`;
    };
    let $n3 = 0;
    const $w3 = new Set();
    const $fill3_0 = ($row) => {
      let $v0 = $row;
      return (part) => {
        if ($v0 !== ($v0 = part.text)) $text($row, $v0);
      };
    };
    const $fill3_1 = ($row) => {
      $row.dataset.k ?? $fresh($row, ++$n3);
      $w3.add($row);
      const $e6 = $row.querySelector("[data-r=tdue6]");
      let $v0 = $row;
      let part;
      $row.addEventListener("click", (event) => {
        event.stopPropagation(); ($dirty |= 2, picked = part.id);
        $flush();
      });
      return ($1) => {
        part = $1;
        if ($v0 !== ($v0 = part.text)) $text($e6, $v0);
      };
    };
    const $fill3 = ($row, $key) => [$fill3_0, $fill3_1][parseInt($key)]($row, $key);
    const $list3 = $reconcile($t3, () => message.parts, $k3, $fill3);
    return ($1) => {
      message = $1;
      {
        $list3();
        $w3.forEach(($r) => $r.parentNode || ($w3.delete($r), $drop($r)));
      }
    };
  };
  const $list1 = $reconcile($t1, () => messages, $k1, $fill1);
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 2) {
      $e0.textContent = picked;
    }
    if ($mask & 1) {
      $list1(0);
      $w1.forEach(($r) => $r.parentNode || ($w1.delete($r), $drop($r)));
    }
  };
  $dirty |= 1;
  $flush();
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=tdue7]");
    if ($hit) {
      (($dirty |= 1, messages = []));
      $flush();
    }
  });
}
