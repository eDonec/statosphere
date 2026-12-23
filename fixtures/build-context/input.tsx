import type { Children } from "statosphere";

interface Strings {
  copyright: string;
  more: string;
  less: string;
}

export const Site = $context<{ locale: string; strings: Strings }>();
const Depth = $context(0);

function Section({ title, children }: { title: string; children: Children }) {
  const depth = $use(Depth);
  return (
    <section data-depth={depth}>
      <h2>{title}</h2>
      <Depth.Provider value={depth + 1}>{children}</Depth.Provider>
    </section>
  );
}

function Footer() {
  const { strings } = $use(Site);
  return <footer>{strings.copyright}</footer>;
}

async function Late() {
  await new Promise((done) => setTimeout(done, 5));
  const { locale } = $use(Site);
  return <p>{locale}</p>;
}

function Toggle() {
  const { strings } = $use(Site);
  const site = $use(Site);
  let open = $state(false);
  return (
    <button type="button" title={site.locale} onClick={() => (open = !open)}>
      {open ? strings.less : `${strings.more} (${site.locale})`}
    </button>
  );
}

function Shell({ children }: { children: Children }) {
  const strings: Strings = { copyright: "Tous droits réservés", more: "Plus", less: "Moins" };
  return (
    <Site.Provider value={{ locale: "fr", strings }}>
      {children}
      <Footer />
    </Site.Provider>
  );
}

export default function Page() {
  return (
    <main>
      <Shell>
        <Section title="Outer">
          <Section title="Inner">
            <Late />
          </Section>
        </Section>
        <Toggle />
        <Site.Provider value={{ locale: "en", strings: { copyright: "All rights reserved", more: "More", less: "Less" } }}>
          <Footer />
        </Site.Provider>
      </Shell>
    </main>
  );
}
