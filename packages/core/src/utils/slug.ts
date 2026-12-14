export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function buildProductSlug(name: string, region: string, externalCategoryId: string): string {
  const nameSlug = slugify(name);
  const regionSlug = slugify(region);
  const fallbackSlug = slugify(externalCategoryId) || "game";

  if (!nameSlug) {
    return fallbackSlug;
  }

  if (regionSlug && regionSlug !== "global" && !nameSlug.includes(regionSlug)) {
    return `${nameSlug}-${regionSlug}`;
  }

  return nameSlug;
}
