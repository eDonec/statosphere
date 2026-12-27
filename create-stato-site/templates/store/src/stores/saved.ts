export const saved = $store({ slugs: [] as string[] }, { persist: "local", key: "__NAME__-saved" });

export function toggleSaved(slug: string): void {
  saved.slugs = saved.slugs.includes(slug) ? saved.slugs.filter((other) => other !== slug) : [...saved.slugs, slug];
}
