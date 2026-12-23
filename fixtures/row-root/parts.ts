const $rows = new WeakMap();
export const $Item = ($root, $props) => {
  const $next = $rows.get($root);
  if ($next) return $next($props);
  let { todo } = $props;
  let editing = false;
  const $e0 = $root.children[0];
  const $flush = () => {
    $root.className = [(true) && "item", (editing) && "editing"].filter(Boolean).join(" ");
    $e0.textContent = todo.title;
  };
  $flush();
  $e0.addEventListener("click", () => {
    (editing = !editing);
    $flush();
  });
  $rows.set($root, ($props) => {
    ({ todo } = $props);
    $flush();
  });
};

export const $Name = ($row, { todo, strong }) => {
  $row.className = [(strong) && "strong"].filter(Boolean).join(" ");
  $row.children[0].textContent = todo.title;
};
