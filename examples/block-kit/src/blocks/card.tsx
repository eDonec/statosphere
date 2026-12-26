import { Theme } from "../theme";
import "./card.css";

interface Props {
  title: JSX.Element | string;
  children?: JSX.Element;
}

export function Card({ title, children, ...rest }: Props & Pick<JSX.IntrinsicElements["article"], "id" | "aria-label">) {
  const theme = $use(Theme);
  return (
    <article {...rest} class={["card", `card-${theme}`]}>
      <h3>{title}</h3>
      {children}
    </article>
  );
}
