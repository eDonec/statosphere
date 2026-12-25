import type { Children } from "statosphere";

interface ButtonProps {
  type?: "button" | "submit";
  title?: string;
  "aria-label"?: string;
  children?: Children;
}

function Button(props: ButtonProps) {
  return <button {...props} />;
}

function Anchor({ to, ...rest }: { to: string; class?: string; title?: string }) {
  return (
    <a class="link" {...rest} href={to} rel="next">
      Next
    </a>
  );
}

function Toggle({ label, ...rest }: { label: string; id?: string; class?: string }) {
  let on = $state(false);
  return (
    <button type="button" {...rest} class={on ? "on" : "off"} onClick={() => (on = !on)}>
      {label}
    </button>
  );
}

function Title({ level: Tag, ...rest }: { level: "h1" | "h2"; id?: string; children?: Children }) {
  return <Tag {...rest} />;
}

export default function Page() {
  const size = { width: 40, height: 30 };
  const lazy = true;
  return (
    <main>
      <Title level="h1" id="top">
        Spread
      </Title>
      <Button type="submit" title={'Say "hi" & go'} aria-label="Send">
        <b>Send</b>
      </Button>
      <Anchor to="/next/" class="strong" />
      <img {...size} src="/a.png" alt="" {...(lazy ? { loading: "lazy" } : {})} />
      <Toggle label="Sound" id="sound" class="given" />
    </main>
  );
}
