/** A device's kind as the dashboard names it. */
export const KIND_LABEL: Record<string, string> = {
  apns: "iPhone",
  fcm: "Android",
  web: "Browser",
};

interface Named {
  id: string;
  kind: string;
  label: string;
  created_at: string;
}

/**
 * What each of one account's devices is called: its own label, or its platform when it has none.
 * Older apps label every phone by its platform alone, so two alike are numbered in the order they
 * were added; otherwise a person's two phones read as one message sent twice.
 */
export function deviceLabels(list: ReadonlyArray<Named>): Map<string, string> {
  const base = (d: Named) => d.label.trim() || (KIND_LABEL[d.kind] ?? d.kind);
  const key = (d: Named) => `${d.kind}\n${base(d).toLowerCase()}`;
  const counts = new Map<string, number>();
  for (const d of list) counts.set(key(d), (counts.get(key(d)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const names = new Map<string, string>();
  for (const d of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const k = key(d);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    names.set(d.id, (counts.get(k) ?? 0) > 1 ? `${base(d)} ${n}` : base(d));
  }
  return names;
}

/** A label with its platform before it, unless the label already says it. */
export function withPlatform(kind: string, label: string): string {
  const platform = KIND_LABEL[kind] ?? kind;
  return label.toLowerCase().includes(platform.toLowerCase()) ? label : `${platform}, ${label}`;
}
