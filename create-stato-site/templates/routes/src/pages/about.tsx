import { Head } from "statosphere";

export default function About() {
  return (
    <article class="prose">
      <Head>
        <title>About | __TITLE__</title>
        <meta name="description" content="What this site is about." />
      </Head>
      <h1 class="title">About</h1>
      <p class="lead">Say who you are and what this site is for.</p>
      <p class="paragraph">
        This page is <code class="code">src/pages/about.tsx</code>. It has no live component of its own.
      </p>
    </article>
  );
}
