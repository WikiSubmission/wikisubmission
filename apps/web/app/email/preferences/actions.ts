"use server";

import { EMAIL_STREAMS } from "@ws/db/contract";
import { authClient } from "../../../lib/auth/server";

const valid = (token: unknown): token is string =>
  typeof token === "string" && token.length >= 32 && token.length <= 128;

/**
 * The email choices of whoever an email's token names, signed in or not: each kind's own choice
 * where they made one. "unknown" for a token that names no one (the database keeps only its
 * hash); "failed" where the read itself failed, which says nothing about the link.
 */
export async function emailChoices(
  token: string,
): Promise<Record<string, boolean> | "unknown" | "failed"> {
  if (!valid(token)) return "unknown";
  const db = await authClient();
  const { data, error } = await db.rpc("email_choices", { p_token: token });
  if (error) {
    console.error("email choices:", error);
    return "failed";
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return "unknown";
  return Object.fromEntries(
    Object.entries(data).filter((e): e is [string, boolean] => typeof e[1] === "boolean"),
  );
}

/** Turns one kind of email on or off for whoever the token names. Answers whether it held. */
export async function chooseEmail(token: string, key: string, on: boolean): Promise<boolean> {
  if (!valid(token) || !EMAIL_STREAMS.some((s) => s.key === key)) return false;
  const db = await authClient();
  const { data, error } = await db.rpc("set_email_choice", {
    p_token: token,
    p_key: key,
    p_on: on,
  });
  if (error) {
    console.error("email choice:", error);
    return false;
  }
  return data === true;
}
