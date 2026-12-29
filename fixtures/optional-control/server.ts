import { $a, $c, $d, $given, $h, $island, $k, $late, $t, $w, type RenderContext } from "statosphere/render";
import type { JSX } from "statosphere";
const $file = "input.tsx";

export function Field({ value, ...props }: { value?: string } & Omit<JSX.IntrinsicElements["input"], "value">, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return $h("<input", $w("input", { ...props, value: undefined }, $ctx, $file, 170, "4:17", { root: $own !== undefined, later: $a("value", value) }, $own === undefined ? $late($ctx, "bick", $load, $own) : $c($ctx, "bick", $file, [value ?? null], [65], $load), $own ?? ""));
}

export function Notes(props: JSX.IntrinsicElements["textarea"], $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return $h("<textarea", $w("textarea", { ...props }, $ctx, $file, 287, "8:20", { root: $own !== undefined }, $own === undefined ? $late($ctx, "pdof", $load, $own) : $c($ctx, "pdof", $file, [props.value ?? null], [291], $load), $own ?? ""), "</textarea>");
}

export function Choice({ children, ...props }: JSX.IntrinsicElements["select"], $ctx: RenderContext, $load?: string, $own?: string, $got = true, $data = $island("auto")) {
  $ctx.used($file);
  return (
    $h("<p", $own === undefined ? $late($ctx, "pcnu", $load, $own) : $c($ctx, "pcnu", $file, [props.value ?? null], [424], $load, $data), $own ?? "", ">", $d($data, "<select", $w("select", { ...props }, $ctx, $file, 420, "14:15", { children: $h($t(children)) }, $own === undefined ? "" : " data-r=\"pcnu0\""), "</select>"), "</p>")
  );
}

export function Limit({ value, on, disabled }: { value?: number; on?: boolean; disabled?: boolean }, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  return (
    $h("<p", $own === undefined ? "" : $c($ctx, "aaqe", $file, [value ?? null, on ?? null], [492, 499], $load), $own ?? "", "><input type=\"checkbox\"", $a("checked", on), $a("disabled", disabled), $own === undefined ? "" : " data-r=\"aaqe0\"", "><input type=\"number\"", $a("value", value), $a("disabled", disabled), $own === undefined ? "" : " data-r=\"aaqe1\"", "></p>")
  );
}

export default function Form($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let text = "";
  let level = 1;
  let busy = false;
  return (
    $h("<form", $c($ctx, "ynor", $file, [], [], $load), ">", $k(Field, { value: text, onInput: $given }, undefined, " data-o=\"ynor0\""), $k(Field, { disabled: busy }, undefined, " data-o=\"ynor1\""), $k(Notes, { value: text }, undefined, " data-o=\"ynor2\""), $k(Notes, { disabled: busy, children: $h("Kept") }, undefined, " data-o=\"ynor3\""), $k(Choice, { value: text, children: $h("<option value=\"\">None</option><option>a</option>") }, undefined, " data-o=\"ynor4\""), $k(Choice, { disabled: busy, children: $h("<option>a</option><option selected>b</option>") }, undefined, " data-o=\"ynor5\""), $k(Limit, { value: level, on: level > 1 }, undefined, " data-o=\"ynor6\""), $k(Limit, { disabled: busy }, undefined, " data-o=\"ynor7\""), "<button type=\"button\" data-r=\"ynor8\">Busy</button></form>")
  );
}
