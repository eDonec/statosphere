import { $b, $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Signup($props: unknown, $ctx: RenderContext, $load?: string) {
  $ctx.used($file);
  let error = null;
  const email = undefined;

  function submit(e: SubmitEvent) {
    e.preventDefault();
    error = email.value.includes("@") ? null : { message: `"${email.value}" is not an email address` };
  }

  return (
    $h("<form", $c($ctx, "hego", $file, [], [], $load), "><input type=\"email\" data-r=\"hego0\">", $b($ctx, $file, "13:8", -1, [{ marker: "hego1", last: 1, name: "p", start: 392, end: 441, html: () => $h("<p class=\"error\" role=\"alert\" data-r=\"hego1\"></p>") }]), "<button>Sign up</button></form>")
  );
}

export default function Page($props: unknown, $ctx: RenderContext) {
  $ctx.used($file);
  return $h("<main>", $t(Signup({}, $ctx)), "</main>");
}
