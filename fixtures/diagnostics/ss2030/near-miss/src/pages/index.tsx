import { Configurator, Size } from "../components/configurator.tsx";

export default function Index() {
  return (
    <main>
      <Configurator>
        <Size />
      </Configurator>
      <Configurator load="visible" />
    </main>
  );
}
