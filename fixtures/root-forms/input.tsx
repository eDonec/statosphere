import type { Children } from "statosphere";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

function Button({ children, ...rest }: Rest) {
  return <button type="button" {...rest}>{children}</button>;
}

function Badge({ render, children, ...props }: { render?: (props: { children?: Children }) => JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["span"], "children">) {
  return render ? <Slot render={render}>{children}</Slot> : <span {...props}>{children}</span>;
}

function Slot({ render, children }: { render: (props: { children?: Children }) => JSX.Element; children?: Children }) {
  return <>{render({ children })}</>;
}

function FieldError({ children, ...props }: { children?: Children } & Omit<JSX.IntrinsicElements["p"], "children">) {
  if (!children) return null;
  return <p role="alert" {...props}>{children}</p>;
}

function Press({ as, children, ...rest }: { as?: typeof Button | "a"; href?: string } & Rest) {
  const Tag = as ?? Button;
  let times = $state(0);
  return <Tag {...rest} title={`${times}`} onClick={() => (times += 1)}>{children}</Tag>;
}

export function Filter() {
  let on = $state(false);
  return (
    <section>
      <Badge aria-pressed={on} onClick={() => (on = !on)}>Open</Badge>
      <Badge render={(props) => <a href="/">{props.children}</a>}>Link</Badge>
      <FieldError hidden={!on}>Wrong</FieldError>
      <FieldError hidden={!on} />
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Filter />
      <Badge class="still">Still</Badge>
      <FieldError />
      <Press>Button</Press>
      <Press as="a" href="/">Link</Press>
    </main>
  );
}
