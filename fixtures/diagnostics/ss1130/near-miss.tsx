export function Slides({ titles }: { titles: string[] }) {
  let index = $state(0);
  return <button onClick={() => (index += 1)}>{titles[index] ?? ""}</button>;
}
export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<"en" | "fr">("en");
  return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
}
