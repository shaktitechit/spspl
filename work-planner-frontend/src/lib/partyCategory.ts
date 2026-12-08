import type { PartyCategoryRecord } from "@/types/party";

export function normalizePartyCategoryName(value: unknown): string {
  if (value == null) return "";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

export function buildPartyCategoryResolver(categories: PartyCategoryRecord[]) {
  const active = categories.filter((c) => c.is_active !== false);
  const byNorm = new Map<string, PartyCategoryRecord>();
  const byId = new Map<string, PartyCategoryRecord>();

  for (const c of categories) {
    byId.set(c._id, c);
    if (c.is_active !== false) {
      byNorm.set(normalizePartyCategoryName(c.name), c);
    }
  }

  return {
    resolveFromName(name: string | undefined): PartyCategoryRecord | null {
      const n = normalizePartyCategoryName(name);
      if (!n) return null;
      return byNorm.get(n) || null;
    },
    resolveFromId(id: string | undefined): PartyCategoryRecord | null {
      if (!id) return null;
      return byId.get(id) || null;
    },
    categoryNames: active.map((c) => c.name).sort(),
    categories: active,
  };
}
