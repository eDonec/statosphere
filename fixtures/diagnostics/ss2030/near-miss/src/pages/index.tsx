import { Configurator, Rows } from "../components/configurator.tsx";

export default function Index() {
  return (
    <main>
      <Configurator load="visible">
        <Rows />
      </Configurator>
    </main>
  );
}
