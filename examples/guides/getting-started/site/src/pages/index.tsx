import { Head } from "statosphere";
import { Counter } from "../components/counter";

export default function Home() {
  return (
    <main>
      <Head>
        <title>My site</title>
      </Head>
      <h1>Hello</h1>
      <Counter start={5} />
    </main>
  );
}
