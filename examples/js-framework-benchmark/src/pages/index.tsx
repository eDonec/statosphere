import { DataTable } from "../components/data-table";
import { Jumbotron } from "../components/jumbotron";

export default function Home() {
  return (
    <div id="main">
      <div class="container">
        <Jumbotron title="StatoSphere" />
        <DataTable />
        <span class="preloadicon glyphicon glyphicon-remove" aria-hidden="true"></span>
      </div>
    </div>
  );
}
