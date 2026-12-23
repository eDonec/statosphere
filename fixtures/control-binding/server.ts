import { $a, $b, $c, $h, $k, $select, $t, $textarea, $v, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Search($props: unknown, $ctx: RenderContext, $load?: string, $own?: string) {
  $ctx.used($file);
  let query = "";

  return (
    $h("<form", $own === "" ? "" : $c($ctx, "sxxz", $file, [], [], $load), "><input type=\"search\"", $a("value", query), $own === "" ? "" : " data-r=\"sxxz0\"", "><output", $own === "" ? "" : " data-r=\"sxxz1\"", ">", $t(query), "</output></form>")
  );
}

export function Order({ plans, extras }: { plans: string[]; extras: string[] }, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let size = "m";
  let count = 1;
  let gift = true;
  let note = "\nSecond line";
  let plan = "free";
  let extra = "";
  let max = 9;
  

  return (
    $h("<form", $c($ctx, "cfcm", $file, [], [], $load), "><select data-r=\"cfcm0\">", $select(size, "<option value=\"s\">Small</option><option value=\"m\">Medium</option>"), "</select><input type=\"number\"", $a("value", count), $a("max", max), " data-r=\"cfcm1\"><input type=\"checkbox\"", $a("checked", gift), " data-r=\"cfcm2\">", $b($ctx, $file, "32:8", 0, [{ marker: "cfcm3", last: 3, name: "textarea", start: 979, end: 1052, html: () => $h("<textarea data-r=\"cfcm3\">", $textarea(note), "</textarea>") }]), $t(plans.map((name) => (
        $h("<label><input type=\"radio\" name=\"plan\"", $a("value", name), $a("checked", plan === name), " data-r=\"cfcm4\"", $v($ctx, "s", $file, [name], [1172]), ">", $t(name), "</label>")
      ))), "<select>", $select("b", $t(extras.map((name) => (
          $h("<option>", $t(name), "</option>")
        )))), "</select><input", $a("value", extra), " data-r=\"cfcm5\"><input", $a("value", extra), " data-r=\"cfcm6\"><button type=\"reset\" data-r=\"cfcm7\">Reset</button><input type=\"hidden\"", $a("value", plan), " data-r=\"cfcm8\"></form>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return (
    $h("<main>", $k(Search, {}), $k(Order, { plans: ["free", "pro"], extras: ["a", "b"] }), "<textarea>", $textarea("a < b"), "</textarea></main>")
  );
}
