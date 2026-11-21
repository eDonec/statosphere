import { Head, type PageProps } from "statosphere";

const posts = [
  { slug: "first-post", title: "The first post", body: "Pages are rendered once, at build time." },
  { slug: "second-post", title: "The second post", body: "A dynamic route lists its pages with paths." },
  { slug: "third-post", title: "The third post", body: "Each post is its own folder with an index.html." },
];

export const paths = () => posts.map((post) => ({ params: { slug: post.slug }, props: { post } }));

export default function Post({ props }: PageProps<typeof paths>) {
  return (
    <main>
      <Head>
        <title>{props.post.title}</title>
      </Head>
      <article>
        <h1>{props.post.title}</h1>
        <p>{props.post.body}</p>
      </article>
      <p>
        <a href="/">Back to the home page</a>
      </p>
    </main>
  );
}
