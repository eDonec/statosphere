import { Head } from "statosphere";

export default function Index() {
  return (
    <main>
      <Head>
        <title>StatoSphere example site</title>
      </Head>
      <h1>StatoSphere example site</h1>
      <p>Every page of this site is plain HTML with no script.</p>
      <p>
        Read the <a href="/blog/first-post/">first post</a>, learn <a href="/about/">about the site</a> or open
        the <a href="/sitemap.xml">sitemap</a>.
      </p>
    </main>
  );
}
