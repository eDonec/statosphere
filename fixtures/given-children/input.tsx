import type { Children } from "statosphere";

function Kind({ children }: { children?: Children }) {
  return <i>{Array.isArray(children) ? "array" : children === null ? "null" : typeof children}</i>;
}

function Lines({ children }: { children?: Children }) {
  return <pre>{typeof children === "string" ? children.split("\n").map((line) => <span>{line}</span>) : children}</pre>;
}

function Value({ children }: { children?: (value: number) => string }) {
  return <p>{children ? children(5) : "5"}</p>;
}

function List({ items, children }: { items: readonly string[]; children: (item: string) => JSX.Element }) {
  return <ul>{items.map(children)}</ul>;
}

function Outer({ children }: { children?: Children }) {
  return <Kind>{children}</Kind>;
}

function Meter() {
  let count = $state(0);
  return (
    <div onClick={() => (count += 1)}>
      <Kind>{count}</Kind>
      <Kind>fixed</Kind>
    </div>
  );
}

const code = "<b>one</b>\n\"two\" & three";

export default function Page() {
  return (
    <main>
      <Lines>{code}</Lines>
      <Lines>
        plain &amp; &lt;simple&gt;
      </Lines>
      <Lines>&copy; kept</Lines>
      <Value>{(value) => `${value} of <10>`}</Value>
      <List items={["a", "<b>"]}>{(item) => <li>{item}</li>}</List>
      <Kind>{null}</Kind>
      <Kind>{undefined}</Kind>
      <Kind>{false}</Kind>
      <Kind>{""}</Kind>
      <Kind>{3}</Kind>
      <Kind>{[1, 2]}</Kind>
      <Kind>one {2}</Kind>
      <Kind><b>element</b></Kind>
      <Outer>through</Outer>
      <Meter />
    </main>
  );
}
