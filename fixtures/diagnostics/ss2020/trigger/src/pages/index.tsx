import { Greeting } from "../components/greeting.tsx";

const label = new Date(0) as unknown as string;

export default function Index() {
  return (
    <main>
      <Greeting label={label} />
    </main>
  );
}
