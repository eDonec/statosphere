import type { Children } from "statosphere";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;

function Button({ children, ...rest }: Rest) {
  return <button type="button" {...rest}>{children}</button>;
}

function Trigger({ render = Button, children, ...rest }: { render?: (props: Rest) => JSX.Element } & Rest) {
  let open = $state(false);
  return render({ ...rest, "aria-expanded": open, onClick: () => (open = !open), children });
}

function Still({ render, children }: { render: (props: Rest) => JSX.Element; children?: Children }) {
  return render({ children });
}

const renderLink = (props: Rest) => <a href="/" {...props} />;

export function Bar({ label }: { label: string }) {
  let uses = $state(0);
  return (
    <div>
      <Trigger>Button</Trigger>
      <Trigger render={renderLink}>Link</Trigger>
      <Trigger title="Named" render={({ children, ...props }) => <span role="button" {...props} onFocus={() => console.log(label)}><i>{children}</i></span>}>Span</Trigger>
      <Still render={(props) => <b>{props.children}</b>}>Still</Still>
      <button type="button" onClick={() => (uses += 1)}>{uses}</button>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Bar label="one" />
      <Trigger render={(props) => <em {...(props as JSX.IntrinsicElements["em"])} />}>Page</Trigger>
    </main>
  );
}
