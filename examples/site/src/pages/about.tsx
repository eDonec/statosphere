import { Head } from "statosphere";
import { Heading } from "../components/heading";

export default function About() {
  return (
    <main>
      <Head>
        <title>About</title>
      </Head>
      <Heading level={1}>About this site</Heading>
      <p>This page stays static: it has no live component and ships no script.</p>
      <Heading level={2}>Where to go next</Heading>
      <p>
        <a href="/">Back to the home page</a>
      </p>
    </main>
  );
}
