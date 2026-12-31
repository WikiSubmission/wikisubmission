/**
 * The capacities a work credits an author in, as the database keeps them
 * (`library_work_authors.role`): Dr. Khalifa is the author of his books and the translator of the
 * Quran, one author record either way.
 */
export const CREDIT_ROLES = ["author", "translator", "editor", "speaker"] as const;
export type CreditRole = (typeof CREDIT_ROLES)[number];

export const CREDIT_ROLE_LABELS: Record<CreditRole, { one: string; many: string }> = {
  author: { one: "Author", many: "Authors" },
  translator: { one: "Translator", many: "Translators" },
  editor: { one: "Editor", many: "Editors" },
  speaker: { one: "Speaker", many: "Speakers" },
};

export const isCreditRole = (value: unknown): value is CreditRole =>
  CREDIT_ROLES.includes(value as CreditRole);

/** Names as a sentence says them: "A", "A and B", "A, B and C". */
const joined = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * A work's credits in one line, in their order: each role's names together, the role said after
 * them unless they are its authors, so the Quran reads "Dr. Rashad Khalifa (Translator)" and a
 * recording "Dr. Rashad Khalifa and community members (Speakers)". The catalog writes the same
 * line in SQL (`library_credit_line`), and the Library check holds them together.
 */
export function creditLine(credits: ReadonlyArray<{ name: string; role?: string | null }>) {
  const roles: Array<{ role: CreditRole; names: string[] }> = [];
  for (const c of credits) {
    const role = isCreditRole(c.role) ? c.role : "author";
    const group = roles.find((r) => r.role === role);
    if (group) group.names.push(c.name);
    else roles.push({ role, names: [c.name] });
  }
  return roles
    .map(({ role, names }) => {
      if (role === "author") return joined(names);
      const label = CREDIT_ROLE_LABELS[role][names.length > 1 ? "many" : "one"];
      return `${joined(names)} (${label})`;
    })
    .join(", ");
}

/**
 * What the reading of a file answers when there are no words in it, as in a scan or a recording.
 * That is how the file is and no failure, so the dashboard says it plainly.
 */
export const NO_WORDS = "There are no words to read in this file. A scan is pictures of its pages.";
