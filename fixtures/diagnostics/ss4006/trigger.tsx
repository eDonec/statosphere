export function Names() {
  const names = $resource(() => Promise.resolve(["Ada", "Grace"]), { initial: ["Ada"] });
  return <p>{names.value.length}</p>;
}

export default function Page() {
  return <Names />;
}
