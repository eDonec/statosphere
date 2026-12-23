import { receive as $receive } from "stato:helper/props";
export function $Badge($root) {
  $receive($root, ([count]) => {
    $root.hidden = count === 0;
    $root.textContent = count;
  });
}
