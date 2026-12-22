export function $Loader($root) {
  let step = 0;
  let error = null;
  let tries = 0;
  let $dirty = 0;
  const $e4 = $root.querySelector("[data-r=aawr4]");
  const $t4 = document.createElement("template");
  const $t6 = $root.querySelector("[data-t=aawr6]");
  const $e6 = $t6.content.firstElementChild;
  const $t9 = $root.querySelector("[data-t=aawr9]");
  const $e9 = $t9.content.firstElementChild;
  const $s4 = [[$e4, $t4], [$e6, $t6], [$e9, $t9]];
  let $i4 = 0;
  const $e5 = $e4.querySelector("[data-r=aawr5]");
  const $e7 = $e6.querySelector("[data-r=aawr7]");
  const $e8 = $e6.querySelector("[data-r=aawr8]");
  const $e10 = $root.querySelector("[data-r=aawr10]");
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m4 = $mask;
    if ($mask & 3) {
      const $n4 = (step === 0) ? 0 : (error) ? 1 : 2;
      if ($n4 !== $i4) {
        $m4 = -1;
        $s4[$i4]?.[0].replaceWith($s4[$i4][1]);
        $i4 = $n4;
        $s4[$i4]?.[1].replaceWith($s4[$i4][0]);
      }
    }
    if ($i4 === 0) {
      if ($m4 & 4) {
        $e5.textContent = tries;
      }
    }
    if ($i4 === 1) {
      if ($m4 & 2) {
        $e7.setAttribute("title", error.message);
        $e7.textContent = error.message;
      }
    }
    if ($mask & 4) {
      $e10.textContent = tries;
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=aawr0]")) {
      (($dirty |= 1, step = 1));
      $flush();
    } else if ($hit.closest("[data-r=aawr1]")) {
      try {
        ($dirty |= 1, step = 2); ($dirty |= 2, error = { message: "Offline" });
      } finally {
        $flush();
      }
    } else if ($hit.closest("[data-r=aawr2]")) {
      (($dirty |= 2, error = null));
      $flush();
    } else if ($hit.closest("[data-r=aawr3]")) {
      $e8.click();
    } else if ($hit.closest("[data-r=aawr8]")) {
      try {
        ($dirty |= 4, tries += 1); ($dirty |= 1, step = 0);
      } finally {
        $flush();
      }
    }
  });
}

export function $Nested($root) {
  let open = true;
  let more = false;
  let n = 0;
  let $dirty = 0;
  const $e3 = $root.querySelector("[data-r=nlzv3]");
  const $t3 = document.createElement("template");
  let $on3 = true;
  const $e4 = $e3.querySelector("[data-r=nlzv4]");
  const $t5 = $e3.querySelector("[data-t=nlzv5]");
  const $e5 = $t5.content.firstElementChild;
  let $on5 = false;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    let $m3 = $mask;
    if ($mask & 1) {
      if (!!(open) !== $on3) {
        $m3 = -1;
        ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
      }
    }
    if ($on3) {
      if ($m3 & 2) {
        $e3.className = ["outer", more && "wide"].filter(Boolean).join(" ");
      }
      if ($m3 & 4) {
        $e3.style.setProperty("--n", n);
        $e4.textContent = n;
      }
      let $m5 = $m3;
      if ($m3 & 2) {
        if (!!(more) !== $on5) {
          $m5 = -1;
          ($on5 = !$on5) ? $t5.replaceWith($e5) : $e5.replaceWith($t5);
        }
      }
      if ($on5) {
        if ($m5 & 4) {
          $e5.hidden = n > 5;
          $e5.textContent = n;
        }
      }
    }
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=nlzv0]")) {
      (($dirty |= 1, open = !open));
      $flush();
    } else if ($hit.closest("[data-r=nlzv1]")) {
      (($dirty |= 2, more = !more));
      $flush();
    } else if ($hit.closest("[data-r=nlzv2]")) {
      (($dirty |= 4, n += 1));
      $flush();
    }
  });
}

export function $Saved($root) {
  const [$p0] = JSON.parse($root.dataset.p);
  let saved = $p0;
  const $own = ($el) => $el.closest("[data-c=fsih]") === $root;
  const $e0 = [...$root.querySelectorAll("[data-r=fsih0]")].find($own);
  const $f1 = [...$root.querySelectorAll("[data-r=fsih1],[data-t=fsih1]")].find($own);
  const $on1 = !$f1.dataset.t;
  const $e1 = $on1 ? $f1 : $f1.content.firstElementChild;
  const $t1 = $on1 ? document.createElement("template") : $f1;
  const $f2 = [...$root.querySelectorAll("[data-r=fsih2],[data-t=fsih2]")].find($own);
  const $on2 = !$f2.dataset.t;
  const $e2 = $on2 ? $f2 : $f2.content.firstElementChild;
  const $t2 = $on2 ? document.createElement("template") : $f2;
  const $s1 = [[$e1, $t1], [$e2, $t2]];
  let $i1 = $on1 ? 0 : $on2 ? 1 : -1;
  const $f3 = [...$root.querySelectorAll("[data-r=fsih3],[data-t=fsih3]")].find($own);
  let $on3 = !$f3.dataset.t;
  const $e3 = $on3 ? $f3 : $f3.content.firstElementChild;
  const $t3 = $on3 ? document.createElement("template") : $f3;
  const $f4 = [...$root.querySelectorAll("[data-r=fsih4],[data-t=fsih4]")].find($own);
  let $on4 = !$f4.dataset.t;
  const $e4 = $on4 ? $f4 : $f4.content.firstElementChild;
  const $t4 = $on4 ? document.createElement("template") : $f4;
  const $flush = () => {
    const $n1 = (saved) ? 0 : 1;
    if ($n1 !== $i1) {
      $s1[$i1]?.[0].replaceWith($s1[$i1][1]);
      $i1 = $n1;
      $s1[$i1]?.[1].replaceWith($s1[$i1][0]);
    }
    if ($i1 === 1) {
      $e2.className = saved ? "" : "unsaved";
    }
    if (!!(!saved) !== $on3) ($on3 = !$on3) ? $t3.replaceWith($e3) : $e3.replaceWith($t3);
    if (!(saved) !== $on4) ($on4 = !$on4) ? $t4.replaceWith($e4) : $e4.replaceWith($t4);
  };
  $e0.addEventListener("click", () => {
    (saved = !saved);
    $flush();
  });
}

export function $Rows($root) {
  let picked = "";
  const $q2 = [...$root.querySelectorAll("[data-r=rkjr2],[data-t=rkjr2]")];
  const $k1 = [...$root.querySelectorAll("[data-r=rkjr1],[data-t=rkjr1]")].map(($f1, $at) => {
    const $on1 = !$f1.dataset.t;
    const $e1 = $on1 ? $f1 : $f1.content.firstElementChild;
    const $t1 = $on1 ? document.createElement("template") : $f1;
    const $f2 = $q2[$at];
    const $on2 = !$f2.dataset.t;
    const $e2 = $on2 ? $f2 : $f2.content.firstElementChild;
    const $t2 = $on2 ? document.createElement("template") : $f2;
    const $s1 = [[$e1, $t1], [$e2, $t2]];
    let $i1 = $on1 ? 0 : $on2 ? 1 : -1;
    return () => {
      {
        const $p1_0 = $e1.dataset.v;
        const $n1 = (picked === $p1_0) ? 0 : 1;
        if ($n1 !== $i1) {
          $s1[$i1]?.[0].replaceWith($s1[$i1][1]);
          $i1 = $n1;
          $s1[$i1]?.[1].replaceWith($s1[$i1][0]);
        }
      }
      if ($i1 === 0) {
        {
          const i = +$e1.dataset.i;
          $e1.setAttribute("title", `${i}: ${picked}`);
        }
      }
    };
  });
  const $flush = () => {
    $k1.forEach(($run) => $run());
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=rkjr0]");
    if ($hit) {
      const $p0_0 = $hit.dataset.v;
      (picked = picked === $p0_0 ? "" : $p0_0);
      $flush();
    }
  });
}

export function $Cards($root) {
  let open = false;
  let n = 0;
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=poen]") === $root;
  const $l3 = [];
  const $k2 = [...$root.querySelectorAll("[data-t=poen2]")].filter($own).map(($t2) => {
    const $e2 = $t2.content.firstElementChild;
    let $on2 = false;
    const $e3 = $e2.querySelector("[data-r=poen3]");
    $l3.push($e3);
    const $e4 = $e2.querySelector("[data-r=poen4]");
    return ($mask) => {
      let $m2 = $mask;
      if ($mask & 1) {
        if (!!(open) !== $on2) {
          $m2 = -1;
          ($on2 = !$on2) ? $t2.replaceWith($e2) : $e2.replaceWith($t2);
        }
      }
      if ($on2) {
        if ($m2 & 2) {
          $e4.textContent = n;
        }
      }
    };
  });
  const $q6 = [...$root.querySelectorAll("[data-r=poen6]")].filter($own);
  const $k5 = [...$root.querySelectorAll("[data-t=poen5]")].filter($own).map(($t5, $at) => {
    const $e5 = $t5.content.firstElementChild;
    const $e6 = $q6[$at];
    const $t6 = document.createElement("template");
    const $s5 = [[$e5, $t5], [$e6, $t6]];
    let $i5 = 1;
    return ($mask) => {
      let $m5 = $mask;
      if ($mask & 1) {
        const $n5 = (open) ? 0 : 1;
        if ($n5 !== $i5) {
          $m5 = -1;
          $s5[$i5]?.[0].replaceWith($s5[$i5][1]);
          $i5 = $n5;
          $s5[$i5]?.[1].replaceWith($s5[$i5][0]);
        }
      }
      if ($i5 === 0) {
        if ($m5 & 2) {
          $e5.textContent = n;
        }
      }
    };
  });
  const $r_close = $l3[0] ?? null;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    $k2.forEach(($run) => $run($mask));
    $k5.forEach(($run) => $run($mask));
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=poen0]") && $own($el)))) {
      (($dirty |= 1, open = true));
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=poen1]") && $own($el)))) {
      $r_close.click();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=poen3]") && $own($el)))) {
      (($dirty |= 1, open = false));
      $flush();
    }
  });
  $l3.forEach(($el) => $el.addEventListener("focus", () => {
    (($dirty |= 2, n += 1));
    $flush();
  }));
}

export function $Rename($root) {
  let editing = true;
  let saves = 0;
  let $dirty = 0;
  let $busy;
  const $e0 = $root.querySelector("[data-r=mest0]");
  const $t0 = document.createElement("template");
  let $on0 = true;
  const $e1 = $root.querySelector("[data-r=mest1]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          if (!!(editing) !== $on0) ($on0 = !$on0) ? $t0.replaceWith($e0) : $e0.replaceWith($t0);
        }
        if ($mask & 2) {
          $e1.textContent = saves;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e0.addEventListener("blur", () => {
    try {
      ($dirty |= 2, saves += 1); ($dirty |= 1, editing = saves < 2);
    } finally {
      $flush();
    }
  });
  $e0.addEventListener("keydown", () => {
    (($dirty |= 1, editing = false));
    $flush();
  });
}

export function $Picks($root) {
  let picked = "b";
  let open = false;
  let n = 0;
  let $dirty = 0;
  const $own = ($el) => $el.closest("[data-c=zoql]") === $root;
  const $q4 = [...$root.querySelectorAll("[data-r=zoql4],[data-t=zoql4]")].filter($own);
  const $k2 = [...$root.querySelectorAll("[data-r=zoql2],[data-t=zoql2]")].filter($own).map(($f2, $at) => {
    const $on2 = !$f2.dataset.t;
    const $e2 = $on2 ? $f2 : $f2.content.firstElementChild;
    const $t2 = $on2 ? document.createElement("template") : $f2;
    const $f4 = $q4[$at];
    const $on4 = !$f4.dataset.t;
    const $e4 = $on4 ? $f4 : $f4.content.firstElementChild;
    const $t4 = $on4 ? document.createElement("template") : $f4;
    const $s2 = [[$e2, $t2], [$e4, $t4]];
    let $i2 = $on2 ? 0 : $on4 ? 1 : -1;
    const $e3 = $e2.querySelector("[data-r=zoql3]");
    return ($mask) => {
      let $m2 = $mask;
      if ($mask & 1) {
        const $p2_0 = $e2.dataset.v;
        const $n2 = (picked === $p2_0) ? 0 : 1;
        if ($n2 !== $i2) {
          $m2 = -1;
          $s2[$i2]?.[0].replaceWith($s2[$i2][1]);
          $i2 = $n2;
          $s2[$i2]?.[1].replaceWith($s2[$i2][0]);
        }
      }
      if ($i2 === 0) {
        if ($m2 & 4) {
          $e3.textContent = n;
        }
      }
    };
  });
  const $q7 = [...$root.querySelectorAll("[data-t=zoql7]")].filter($own);
  const $k6 = [...$root.querySelectorAll("[data-t=zoql6]")].filter($own).map(($t6, $at) => {
    const $e6 = $t6.content.firstElementChild;
    const $t7 = $q7[$at];
    const $e7 = $t7.content.firstElementChild;
    const $s6 = [[$e6, $t6], [$e7, $t7]];
    let $i6 = -1;
    return ($mask) => {
      let $m6 = $mask;
      if ($mask & 6) {
        const i = +$e6.dataset.i;
        const $n6 = (open) ? (n > i) ? 0 : 1 : -1;
        if ($n6 !== $i6) {
          $m6 = -1;
          $s6[$i6]?.[0].replaceWith($s6[$i6][1]);
          $i6 = $n6;
          $s6[$i6]?.[1].replaceWith($s6[$i6][0]);
        }
      }
      if ($i6 === 0) {
        if ($m6 & 4) {
          {
            const i = +$e6.dataset.i;
            $e6.setAttribute("title", `${n} over ${i}`);
          }
        }
      }
    };
  });
  const $t8 = [...$root.querySelectorAll("[data-t=zoql8]")].find($own);
  const $e8 = $t8.content.firstElementChild;
  const $t9 = [...$root.querySelectorAll("[data-t=zoql9]")].find($own);
  const $e9 = $t9.content.firstElementChild;
  const $s8 = [[$e8, $t8], [$e9, $t9]];
  let $i8 = -1;
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    $k2.forEach(($run) => $run($mask));
    $k6.forEach(($run) => $run($mask));
    let $m8 = $mask;
    if ($mask & 6) {
      const $n8 = (n > 1) ? 0 : (open) ? 1 : -1;
      if ($n8 !== $i8) {
        $m8 = -1;
        $s8[$i8]?.[0].replaceWith($s8[$i8][1]);
        $i8 = $n8;
        $s8[$i8]?.[1].replaceWith($s8[$i8][0]);
      }
    }
    if ($i8 === 1) {
      if ($m8 & 4) {
        $e9.textContent = n;
      }
    }
  };
  $root.addEventListener("click", ($ev) => {
    let $hit;
    if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=zoql0]") && $own($el)))) {
      (($dirty |= 2, open = !open));
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=zoql1]") && $own($el)))) {
      (($dirty |= 4, n += 1));
      $flush();
    } else if (($hit = $ev.composedPath().find(($el) => $el.matches?.("[data-r=zoql5]") && $own($el)))) {
      const $p5_0 = $hit.dataset.v;
      (($dirty |= 1, picked = $p5_0));
      $flush();
    }
  });
}

export function $Draft($root) {
  let editing = true;
  let saves = 0;
  let $dirty = 0;
  let $busy;
  const $e0 = $root.querySelector("[data-r=szqf0]");
  const $t0 = document.createElement("template");
  const $t1 = $root.querySelector("[data-t=szqf1]");
  const $e1 = $t1.content.firstElementChild;
  const $s0 = [[$e0, $t0], [$e1, $t1]];
  let $i0 = 0;
  const $e2 = $root.querySelector("[data-r=szqf2]");
  const $flush = ($v) => {
    if ($busy) return $v;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          const $n0 = (editing) ? 0 : 1;
          if ($n0 !== $i0) {
            $s0[$i0]?.[0].replaceWith($s0[$i0][1]);
            $i0 = $n0;
            $s0[$i0]?.[1].replaceWith($s0[$i0][0]);
          }
        }
        if ($mask & 2) {
          $e2.textContent = saves;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
    return $v;
  };
  $e0.addEventListener("blur", async () => { try { ($dirty |= 1, editing = false); ($dirty |= 2, saves += 1); await $flush(Promise.resolve()); ($dirty |= 2, saves += 1); } finally { $flush(); } });
  $e0.addEventListener("keydown", () => {
    (($dirty |= 1, editing = false));
    $flush();
  });
}

export function $Leave($root) {
  let editing = true;
  let left = 0;
  let $dirty = 0;
  let $busy;
  const $e0 = $root.querySelector("[data-r=xyfx0]");
  const $t0 = document.createElement("template");
  const $t1 = $root.querySelector("[data-t=xyfx1]");
  const $e1 = $t1.content.firstElementChild;
  const $s0 = [[$e0, $t0], [$e1, $t1]];
  let $i0 = 0;
  const $e2 = $root.querySelector("[data-r=xyfx2]");
  const $e3 = $root.querySelector("[data-r=xyfx3]");
  const $flush = () => {
    if ($busy) return;
    $busy = 1;
    try {
      do {
        const $mask = $dirty;
        $dirty = 0;
        if ($mask & 1) {
          const $n0 = (editing) ? 0 : 1;
          if ($n0 !== $i0) {
            $s0[$i0]?.[0].replaceWith($s0[$i0][1]);
            $i0 = $n0;
            $s0[$i0]?.[1].replaceWith($s0[$i0][0]);
          }
        }
        if ($mask & 2) {
          $e3.textContent = left;
        }
      } while ($dirty);
    } finally {
      $busy = 0;
    }
  };
  $e0.addEventListener("blur", () => {
    $e2.click();
  });
  $e0.addEventListener("keydown", () => {
    (($dirty |= 1, editing = false));
    $flush();
  });
  $e2.addEventListener("click", () => {
    try {
      ($dirty |= 2, left += 1); ($dirty |= 1, editing = false);
    } finally {
      $flush();
    }
  });
}
