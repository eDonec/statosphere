import { Head } from "statosphere";

export default function About() {
  return (
    <main>
      <Head>
        <title>About</title>
      </Head>
      <h1>About this site</h1>
      <p>This page stays static: it has no live component and ships no script.</p>
      <p>
        <a href="/">Back to the home page</a>
      </p>
    </main>
  );
}
