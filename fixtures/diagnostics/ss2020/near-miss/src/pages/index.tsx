import { Greeting } from "../components/greeting.tsx";

const label = new Date(0).toISOString();

export default function Index() {
  return (
    <main>
      <Greeting label={label} />
    </main>
  );
}
