/**
 * The religions a person may give, in the order the Account lists them: the stored key (a wire
 * value the database's check on `profiles.religion` names) and the words shown. Submitter is
 * first and opens a community.
 */
export const RELIGIONS = [
  { key: "submitter", label: "Submitter" },
  { key: "muslim", label: "Muslim" },
  { key: "christian", label: "Christian" },
  { key: "jewish", label: "Jewish" },
  { key: "buddhist", label: "Buddhist" },
  { key: "hindu", label: "Hindu" },
  { key: "bahai", label: "Bahá'í" },
  { key: "sikh", label: "Sikh" },
  { key: "agnostic_atheist", label: "Agnostic or atheist" },
  { key: "undecided", label: "Undecided or exploring" },
  { key: "other", label: "Another religion" },
] as const;

export type Religion = (typeof RELIGIONS)[number]["key"];

export const isReligion = (value: unknown): value is Religion =>
  typeof value === "string" && RELIGIONS.some((r) => r.key === value);

/** The words for a stored religion, or null where none is given. */
export const religionLabel = (key: string | null | undefined): string | null =>
  RELIGIONS.find((r) => r.key === key)?.label ?? null;
