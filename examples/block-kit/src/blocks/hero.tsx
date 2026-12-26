import logo from "../assets/logo.svg";
import { Heading } from "./heading";
import copy from "./copy-link.client";

export function Hero({ title, id, copied }: { title: JSX.Element | string; id: string; copied: string }) {
  return (
    <header id={id}>
      <img src={logo} alt="" width="48" height="48" />
      <Heading level={1} text={title} />
      <a href={`#${id}`} use={copy.with({ copied })}>
        Link to this page
      </a>
    </header>
  );
}
