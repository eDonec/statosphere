export interface Start {
  runs: readonly string[];
  apart: readonly string[];
}

export interface Arranged {
  first: readonly string[];
  apart: ReadonlySet<string>;
}

export function arranged(components: readonly { id: string; load: string }[], urlOf: (id: string) => string | undefined, startOf: (url: string) => Start, places: () => (id: string) => number | undefined): Arranged {
  const eager = new Map<string, string>();
  const apart = new Set<string>();
  for (const { id, load } of components) {
    const url = urlOf(id);
    if (url === undefined) continue;
    if (load !== "eager") for (const one of startOf(url).apart) apart.add(one);
    else if (!eager.has(url)) eager.set(url, id);
  }
  const ran = (urls: Iterable<string>): string => [...new Set([...urls].flatMap((url) => startOf(url).runs))].join("\n");
  if ([...eager.keys()].filter((url) => startOf(url).runs.length > 0).length < 2) return { first: [], apart };
  const placeOf = places();
  const place = (id: string): number => placeOf(id) ?? Number.MAX_SAFE_INTEGER;
  const first = [...eager].sort(([, a], [, b]) => place(a) - place(b)).map(([url]) => url);
  return { first: ran(first) === ran(eager.keys()) ? [] : first, apart };
}
