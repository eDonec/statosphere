const money = (cents: number): string => (cents / 100).toFixed(2);
export const $Price = ($row, { cents, currency = "EUR", strong }) => {
  (strong) == null || (strong) === false ? $row.removeAttribute("data-strong") : $row.setAttribute("data-strong", (strong) === true ? "" : strong);
  $row.children[0].textContent = currency;
  const $e1 = $row.children[1];
  $e1.style.setProperty("width", `${cents}px`);
  $e1.textContent = money(cents);
};

import { safeUrl as $safeUrl } from "stato:helper/safe-url";
export const $Mark = ($row, props) => {
  let $u0 = props.href;
  if (($u0 ?? false) === false) $row.removeAttribute("href");
  else if (($u0 = $safeUrl($u0 === true ? "" : `${$u0}`, 0)) !== $row.getAttribute("href")) $row.setAttribute("href", $u0);
};
