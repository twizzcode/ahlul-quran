export function normalizeR2PublicUrl(value: string) {
  const trimmed = value.trim().replace(/\/+$/, "");

  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;

  return `https://${trimmed}`;
}

export function resolveR2PublicUrl(value: string | null | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) return "";

  if (/^(https?:|data:|blob:|\/)/i.test(trimmed)) return trimmed;

  return `${normalizeR2PublicUrl(process.env.R2_PUBLIC_URL ?? "")}/${trimmed.replace(/^\/+/, "")}`;
}
