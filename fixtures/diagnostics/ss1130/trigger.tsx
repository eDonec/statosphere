export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<string>("en");
  return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
}
