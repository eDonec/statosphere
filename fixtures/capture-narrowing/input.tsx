interface City {
  name: string;
  founded: Date;
  mayor: { name: string; age: number };
  tags: string[];
}

const isOld = (city: City): boolean => city.name.length > 3;

export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<"en" | "fr">("en");
  return <button type="button" onClick={() => (lang = lang === "en" ? "fr" : "en")}>{labels[lang]}</button>;
}

export function Cities({ cities }: { cities: City[] }) {
  let age = $state(0);
  return (
    <ul onClick={() => (age += 10)}>
      {cities.filter((city) => city.mayor.age > age && city.tags.length > 0).map((city) => <li key={city.name}>{city.name}</li>)}
    </ul>
  );
}

export function Names({ names }: { names: { first: string; last: string }[] }) {
  let query = $state("");
  return (
    <div>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <ul>{names.filter(({ last }) => last.includes(query)).map((n) => <li key={n.last}>{n.first} {n.last}</li>)}</ul>
    </div>
  );
}

export default function Page() {
  const cities: City[] = [{ name: "Fez", founded: new Date(0), mayor: { name: "A", age: 40 }, tags: ["old"] }];
  return (
    <main>
      <Greeting labels={{ en: "Hello", fr: "Bonjour", de: "Hallo" }} />
      <Cities cities={cities.filter((city) => !isOld(city))} />
      <Names names={[{ first: "Ada", last: "Byron" }]} />
    </main>
  );
}
