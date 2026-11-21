import type { PageProps } from "statosphere";

export const paths = () => [];

export default function Post({ params }: PageProps) {
  return <article>{params.slug}</article>;
}
