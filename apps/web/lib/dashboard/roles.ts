import type { Role } from "@ws/db";

/** A role as a label: sentence case, as every label is. The database keeps the lowercase name. */
export const roleLabel = (role: Role) => role.charAt(0).toUpperCase() + role.slice(1);
