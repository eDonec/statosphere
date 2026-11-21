import { Head as DocumentHead } from "statosphere";

function Summary({ text }: { text: string }) {
  return (
    <p>
      <DocumentHead>
        <meta name="description" content={text} />
        <link rel="canonical" href="https://example.com/post/" />
        <link rel="icon" href="/favicon.svg" />
      </DocumentHead>
      {text}
    </p>
  );
}

export default function Page() {
  return (
    <article>
      <DocumentHead>
        <title>Post</title>
        <meta property="og:title" content="Post" />
      </DocumentHead>
      <h1>Post</h1>
      <Summary text="A post about heads." />
    </article>
  );
}
