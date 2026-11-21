const post = { title: "Closing tags: </script>" };

export default function Index() {
  return (
    <main>
      <script type="application/ld+json">{JSON.stringify(post).replaceAll("<", "\\u003c")}</script>
    </main>
  );
}
