import { Head, type PageProps } from "statosphere";
import { WantButton } from "../../components/want-button";
import { plants } from "../../plants";

export const paths = () => plants.map((plant) => ({ params: { slug: plant.slug }, props: { plant } }));

export default function PlantPage({ props }: PageProps<typeof paths>) {
  const { plant } = props;
  return (
    <article>
      <Head>
        <title>{plant.name} | Fern Lane</title>
        <meta name="description" content={plant.text} />
      </Head>
      <h1>{plant.name}</h1>
      <p>{plant.text}</p>
      <dl>
        <dt>Light</dt>
        <dd>{plant.light}</dd>
        <dt>Safe for pets</dt>
        <dd>{plant.petSafe ? "Yes" : "No"}</dd>
        <dt>Price</dt>
        <dd>€{plant.price}</dd>
      </dl>
      <WantButton slug={plant.slug} />
      <p>
        <a href="/">All plants</a>
      </p>
    </article>
  );
}
