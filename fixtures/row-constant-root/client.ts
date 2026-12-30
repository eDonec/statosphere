import { reconcile as $reconcile } from "stato:helper/reconcile";
import { push as $push, receive as $receive } from "stato:helper/props";
import { fresh as $fresh } from "stato:helper/rows";
import { scope as $scope } from "stato:helper/context-scopes";
export function $RowMenu($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let label = $p0;
  let $dirty = 1;
  const $d_length = () => (label).length;
  let $c_text, $k0_text;
  const $d_text = () => ((Object.is($k0_text, $k0_text = label)) && $c_text || ($c_text = [`${label.trim()} (${$d_length()})`]))[0];
  const $text = ($el, $value) => {
    ($el.childNodes[1] || $el.querySelector("br") ? $el : $el.lastChild || $el).textContent = $value;
  };
  const $own = ($el) => $scope($el, "aoxe") === $root;
  const $q1 = [...$root.parentNode.querySelectorAll("[data-r=aoxe1],[data-t=aoxe1]")].filter($own);
  const $k0 = [...$root.parentNode.querySelectorAll("[data-r=aoxe0],[data-t=aoxe0]")].filter($own).map(($f0, $at) => {
    const $on0 = !$f0.dataset.t;
    const $e0 = $on0 ? $f0 : $f0.content.firstElementChild;
    const $t0 = $on0 ? document.createElement("template") : $f0;
    const $f1 = $q1[$at];
    const $on1 = !$f1.dataset.t;
    const $e1 = $on1 ? $f1 : $f1.content.firstElementChild;
    const $t1 = $on1 ? document.createElement("template") : $f1;
    const $s0 = [[$e0, $t0], [$e1, $t1]];
    let $i0 = $on0 ? 0 : $on1 ? 1 : -1;
    return () => {
      const $n0 = ($d_length() > 3) ? 0 : 1;
      if ($n0 !== $i0) {
        $s0[$i0]?.[0].replaceWith($s0[$i0][1]);
        $s0[$i0]?.[1].content.append($s0[$i0][0]);
        $i0 = $n0;
        $s0[$i0]?.[1].replaceWith($s0[$i0][0]);
      }
      if ($i0 === 0) {
        $text($e0, $d_text());
      }
      if ($i0 === 1) {
        $text($e1, $d_text());
      }
    };
  });
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) $k0.forEach(($run) => $run());
  };
  $receive($root, ([$n0]) => {
    Object.is(label, label = $n0) || ($dirty |= 1);
    $flush();
  });
}

export function $Titled($root) {
  const [title] = JSON.parse($root.dataset.p);
  {
    document.title = title;
  }
}

export function $List($root) {
  let items = [{ id: 1, name: "Ada" }];
  const $own = ($el) => $el.closest("[data-c=fysw]") === $root;
  const $t0 = [...$root.querySelectorAll("[data-t=fysw0]")].find($own);
  const $k0 = (item) => item.id;
  let $n0 = 0;
  const $fill0 = ($row) => {
    $row.dataset.k ?? $fresh($row, ++$n0);
    const $e2 = $row.querySelector("[data-o=fysw2]");
    return (item) => {
      $push($e2, [item.name]);
    };
  };
  const $list0 = $reconcile($t0, () => items, $k0, $fill0);
  const $flush = () => {
    $list0(0);
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=fysw1]") && $own($el));
    if ($hit) {
      (items = [...items, { id: items.length + 1, name: "Grace" }]);
      $flush();
    }
  });
}
