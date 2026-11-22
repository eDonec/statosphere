import "./tabs.css";

export interface Tab { label: string; body: string }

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
