import { FilterLink } from "./filter-link";

export function Filters() {
  return (
    <ul class="filters">
      <li><FilterLink filter="all" href="#/" label="All" /></li>
      <li><FilterLink filter="active" href="#/active" label="Active" /></li>
      <li><FilterLink filter="completed" href="#/completed" label="Completed" /></li>
    </ul>
  );
}
