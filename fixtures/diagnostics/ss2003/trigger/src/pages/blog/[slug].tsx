import type { PageProps } from "statosphere";

export const paths = () => [
  { params: { slug: "first" }, props: { n: 1 } },
  { params: { slug: "first" }, props: { n: 2 } },
];

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
