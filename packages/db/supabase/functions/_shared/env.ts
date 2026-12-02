// Reading the environment. Name the variable in a string at each call, so
// scripts/check-functions-env.mjs can match it to the launcher's list.

/**
 * A variable's value, trimmed. Without `"optional"` an unset or blank variable is an error naming
 * it; with it, undefined, as a cleared Coolify variable is.
 */
export function env(name: string): string;
export function env(name: string, optional: "optional"): string | undefined;
export function env(name: string, optional?: "optional"): string | undefined {
  const value = Deno.env.get(name)?.trim();
  if (value) return value;
  if (optional) return undefined;
  throw new Error(`Missing ${name}`);
}
