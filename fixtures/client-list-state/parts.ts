const money = (cents: number): string => (cents / 100).toFixed(2);
export const $Money = ($row, { cents, note = "" }) => {
  $row.setAttribute("title", note);
  const $e0 = $row.children[0];
  $e0.setAttribute("value", String(cents));
  $e0.textContent = money(cents);
};

const $rows = new WeakMap();
export const $Note = ($root, $props) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  let { name, start = 0 } = $props;
  const $d_label = () => (`${name}: ${count}`);
  const add = () => {
    count += 1;
  };
  let open = false;
  let count = start;
  const $e0 = $root.children[0];
  const $e1 = $root.children[1];
  const $e2 = $root.children[2];
  const $flush = () => {
    $e0.ariaExpanded = open;
    $e0.textContent = $d_label();
    $e2.hidden = !open;
    $e2.textContent = `${$d_label()} for ${name}`;
  };
  $flush();
  $e0.addEventListener("click", () => {
    (open = !open);
    $flush();
  });
  $e1.addEventListener("click", ($ev) => {
    add($ev);
    $flush();
  });
  $rows.set($root, ($props) => {
    ({ name, start = 0 } = $props);
    $flush();
  });
};

const $rows = new WeakSet();
export const $Like = ($root) => {
  if ($rows.has($root)) return;
  $rows.add($root);
  let liked = false;
  const $flush = () => {
    $root.textContent = liked ? "Liked" : "Like";
  };
  $flush();
  $root.addEventListener("click", () => {
    (liked = !liked);
    $flush();
  });
};
