import type { PageProps } from "statosphere";

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
