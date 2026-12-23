const load = (signal?: AbortSignal): Promise<string[]> => (signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve(["Ada", "Grace"]));

export function Names() {
  const names = $resource(() => load(), { initial: ["Ada"] });
  return <p>{names.value.length}</p>;
}

export default function Page() {
  return <Names />;
}
