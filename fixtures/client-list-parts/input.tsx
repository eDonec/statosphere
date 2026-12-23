interface Line {
  id: string;
  name: string;
  cents: number;
  href: string;
}

const money = (cents: number): string => (cents / 100).toFixed(2);

function Price({ cents, currency = "EUR", strong }: { cents: number; currency?: string; strong?: boolean }) {
  return (
    <span class="price" data-strong={strong}>
      <small>{currency}</small>
      <b style={{ color: "red", width: `${cents}px` }}>{money(cents)}</b>
    </span>
  );
}

const Mark = (props: { href: string }) => (
  <a class="mark" href={props.href}>
    See
  </a>
);

function Rule() {
  return <hr class="rule" />;
}

export function Lines({ first }: { first: Line[] }) {
  let lines = $state(first);
  let currency = $state("EUR");
  return (
    <div>
      <button type="button" onClick={() => ((lines = lines.toReversed()), (currency = "USD"))}>
        Turn
      </button>
      <ul>
        {lines.map((line) => (
          <li key={line.id}>
            {line.name}
            <Price strong cents={line.cents} currency={currency} />
            <Mark href={line.href} />
            <Rule />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return (
    <main>
      <Price cents={5} />
      <Lines first={[{ id: "a", name: "Mug", cents: 1250, href: "/mug/" }]} />
    </main>
  );
}
