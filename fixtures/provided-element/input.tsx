import type { Children } from "statosphere";

const Tabs = $context.live<{ tab: string }>();
const Level = $context(1);

export function TabGroup({ first, children }: { first: string; children: Children }) {
  let tab = $state(first);
  return (
    <Level.Provider value={2}>
      <Tabs.Provider value={{ tab }}>
        <section class="tabs" data-tab={tab}>
          <button type="button" onClick={() => (tab = first)}>Reset</button>
          {children}
        </section>
      </Tabs.Provider>
    </Level.Provider>
  );
}

export function Tab({ name }: { name: string }) {
  const tabs = $use(Tabs);
  return <button type="button" aria-selected={tabs.tab === name} onClick={() => (tabs.tab = name)}>{name}</button>;
}

export default function Page() {
  return (
    <main>
      <TabGroup first="one">
        <Tab name="one" />
        <Tab name="two" />
      </TabGroup>
    </main>
  );
}
