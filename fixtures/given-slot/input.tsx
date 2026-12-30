import { type Children, Slot } from "statosphere";

type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
type Props = { render?: JSX.Element } & Rest;

function Toggle({ render, children, ...rest }: Props) {
  let on = $state(false);
  return (
    <Slot
      of={render ?? <button type="button" />}
      {...rest}
      class={on ? "on" : "off"}
      style={{ color: on ? "red" : "blue" }}
      aria-pressed={on}
      onClick={(event) => {
        rest.onClick?.(event);
        on = !on;
      }}
    >
      {children}
    </Slot>
  );
}

function Still({ render, children, ...rest }: Props) {
  return (
    <Slot of={render ?? <b />} {...rest} data-still>
      {children}
    </Slot>
  );
}

const Look = ({ children, ...rest }: Rest) => (
  <button type="button" {...rest}>
    {children}
  </button>
);

export default function Page() {
  let count = $state(0);
  return (
    <section>
      <Toggle>Own</Toggle>
      <Toggle render={<a href="#bold" class="link" aria-pressed="true" />}>Bold</Toggle>
      <Toggle render={<a href="#more" class={{ hot: count > 1 }} style={{ top: `${count}px` }} onClick={() => (count += 1)} />}>More</Toggle>
      <Toggle render={<Look class="look" />}>Look</Toggle>
      <Still render={<i title={`${count}`} />}>Still</Still>
      <Still render={<em id="fixed" />}>Fixed</Still>
    </section>
  );
}
