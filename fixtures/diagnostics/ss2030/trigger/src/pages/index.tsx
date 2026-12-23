import { Configurator, Size } from "../components/configurator.tsx";

export default function Index() {
  return (
    <main>
      <Configurator load="visible">
        <Size />
      </Configurator>
    </main>
  );
}
