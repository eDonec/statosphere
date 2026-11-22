interface Tab { label: string; body: string }

export function Tabs({ items }: { items: Tab[] }) {
  let selected = $state(0);

  return (
    <div class="tabs">
      <div role="tablist">
        {items.map((item, i) => (
          <button
            role="tab"
            aria-selected={selected === i}
            tabindex={selected === i ? 0 : -1}
            onClick={() => (selected = i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <section role="tabpanel" hidden={selected !== i}>{item.body}</section>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <Tabs
      items={[
        { label: "Build", body: "Pages are rendered to HTML at build time." },
        { label: "Ship", body: "Each interactive component ships one small script." },
        { label: "Host", body: "Any server that returns files will do." },
      ]}
    />
  );
}
