import { Head } from "statosphere";
import { Counter } from "../components/counter";
import { Tabs } from "../components/tabs";

export default function Index() {
  return (
    <main>
      <Head>
        <title>StatoSphere example site</title>
      </Head>
      <h1>StatoSphere example site</h1>
      <p>Every page of this site is complete HTML. The counter and the tabs below each add one small script.</p>
      <Counter start={5} />
      <Tabs
        items={[
          { label: "Build", body: "Pages are rendered to HTML at build time." },
          { label: "Ship", body: "Each interactive component ships one small script." },
          { label: "Host", body: "Any server that returns files will do." },
        ]}
      />
      <p>
        Read the <a href="/blog/first-post/">first post</a>, learn <a href="/about/">about the site</a> or open
        the <a href="/sitemap.xml">sitemap</a>.
      </p>
    </main>
  );
}
