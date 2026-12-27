export function Card({ title, text, href }: { title: string; text: string; href: string }) {
  return (
    <li class="card">
      <h3 class="card-title">
        <a class="card-link" href={href}>{title}</a>
      </h3>
      <p class="card-text">{text}</p>
    </li>
  );
}
