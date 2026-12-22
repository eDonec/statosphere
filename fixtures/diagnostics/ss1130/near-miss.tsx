export function Greeting({ labels }: { labels: Record<string, string> }) {
  let lang = $state<"en" | "fr">("en");
  return <button onClick={() => (lang = "fr")}>{labels[lang]}</button>;
}
