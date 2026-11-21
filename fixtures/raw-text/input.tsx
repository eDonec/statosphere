const data = { name: "Fish & Chips", note: "</p> is fine here" };

export default function Page() {
  return (
    <main>
      <style>{"main > p { color: red }"}</style>
      <script type="application/ld+json">{JSON.stringify(data)}</script>
      <script>console.log(1 &lt; 2)</script>
      <p>{"a > b & c"}</p>
    </main>
  );
}
