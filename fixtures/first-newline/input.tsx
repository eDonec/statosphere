const code = "\nlet a = 1;";

export default function Page() {
  return (
    <main>
      <pre>{code}</pre>
      <pre><code>{code}</code></pre>
      <pre>Fixed {code}</pre>
      <textarea>{code}</textarea>
      <p>{code}</p>
    </main>
  );
}
