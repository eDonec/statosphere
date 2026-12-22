import { Head } from "statosphere";
import { Heading } from "../components/heading";
import { type Person, PeopleTable } from "../components/people-table";

const people: Person[] = [
  ["Grace Hopper", "Compilers", "1952-05-01"],
  ["Ada Lovelace", "Analysis", "1843-09-01"],
  ["Alan Turing", "Machines", "1936-11-12"],
  ["Katherine Johnson", "Orbits", "1953-06-15"],
  ["Edsger Dijkstra", "Compilers", "1952-03-01"],
  ["Barbara Liskov", "Languages", "1972-09-01"],
  ["Donald Knuth", "Analysis", "1968-01-01"],
  ["Margaret Hamilton", "Orbits", "1965-02-10"],
  ["John Backus", "Languages", "1950-10-02"],
  ["Frances Allen", "Compilers", "1957-07-15"],
  ["Tony Hoare", "Languages", "1960-08-01"],
  ["Annie Easley", "Orbits", "1955-04-20"],
].map(([name = "", team = "", joined = ""], index) => ({ id: index + 1, name, team, joined }));

export default function People() {
  return (
    <main>
      <Head>
        <title>People</title>
      </Head>
      <Heading level={1}>People</Heading>
      <p>The build renders every row of this table. The script filters, sorts and pages through them.</p>
      <PeopleTable people={people} />
    </main>
  );
}
