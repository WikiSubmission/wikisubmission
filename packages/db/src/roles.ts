import { Constants } from "./types.gen.ts";

/**
 * The roles, lowest first. Each holds every right of the ones before it. The order is the enum's
 * in the database, which `has_role` ranks by, read from the generated types so it has one source.
 */
export const ROLES = Constants.public.Enums.app_role;

export type Role = (typeof ROLES)[number];

export const isRole = (value: unknown): value is Role =>
  typeof value === "string" && (ROLES as readonly string[]).includes(value);

/** "At least this role", the one question every check asks. A stranger (null) has no role. */
export const atLeast = (role: Role | null | undefined, minimum: Role): boolean =>
  role != null && ROLES.indexOf(role) >= ROLES.indexOf(minimum);
