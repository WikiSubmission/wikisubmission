import "server-only";
import type { AiAllowance } from "@ws/db/contract";
import { authClient } from "../../../../lib/auth/server";

export async function myAllowance(): Promise<AiAllowance | null> {
  const db = await authClient();
  const { data, error } = await db.rpc("my_ai_allowance");
  if (error || !data) {
    console.error("ai allowance:", error?.code, error?.message ?? "No allowance returned.");
    return null;
  }
  return data as unknown as AiAllowance;
}
