import { Head } from "statosphere";
import { PlantFinder } from "../components/plant-finder";
import { plants } from "../plants";

export default function Home() {
  return (
    <>
      <Head>
        <title>Fern Lane: house plants</title>
        <meta name="description" content="House plants that are hard to kill, from a small shop on Fern Lane." />
      </Head>
      <h1>House plants that are hard to kill</h1>
      <p>We sell a few plants that we know well.</p>
      <PlantFinder plants={plants} />
    </>
  );
}
