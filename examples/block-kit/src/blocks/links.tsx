interface Item {
  text: string;
  href: string;
  external?: boolean;
}

const Mark = () => <small> (opens another site)</small>;

const entry = ({ text, href, external = false }: Item) => (
  <li>
    <a href={href} {...(external ? { rel: "noopener", target: "_blank" } : {})}>
      {text}
      {external && <Mark />}
    </a>
  </li>
);

export const Links = ({ items }: { items: readonly Item[] }) => <ul>{items.map(entry)}</ul>;
