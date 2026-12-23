export function Names() {
  const names = $resource(({ signal }) => fetch("/", { signal }).then((page) => [page.url]), { initial: ["Ada"] });
  return <p>{names.value.length}</p>;
}

export default function Page() {
  return <Names />;
}
