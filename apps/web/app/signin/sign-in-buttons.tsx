"use client";

import { BrandGlyph, Button, Text, TextButton, ThinkingStar, VStack } from "@ws/ui";
import { useEffect, useState } from "react";
import { Failure } from "../../components/failure";
import { browserAuth } from "../../lib/auth/client";
import { welcomeHref } from "../../lib/auth/next";

type Provider = "apple" | "google";
type Way = Provider | "passkey";
const NAME: Record<Provider, string> = { apple: "Apple", google: "Google" };
const PROVIDERS: Provider[] = ["apple", "google"];
/** How a passkey comes to be: added in Settings to an account Apple or Google made. */
const PASSKEY_HOW = "A passkey is added in Settings, after signing in with Apple or Google.";

/**
 * The ways in. Apple and Google are stacked at one width with the glyph beside the label, as the
 * providers draw their own; they send the person to the provider and back to /auth/callback, then
 * on to `next` by way of the welcome. A passkey, offered where the browser can use one, is a line
 * beneath them: it runs the browser's own prompt here and lands on the welcome with the session
 * already in the cookies. Errors appear beneath the ways in only when there is something to report.
 */
export function SignInButtons({
  next,
  initialError,
}: {
  next: string;
  initialError: string | null;
}) {
  const [busy, setBusy] = useState<Way | null>(null);
  const [passkeys, setPasskeys] = useState(false);
  useEffect(() => {
    setPasskeys("PublicKeyCredential" in window);
  }, []);
  const [error, setError] = useState<string | null>(
    initialError ? "Sign-in did not finish. Try again." : null,
  );
  // Backing out of the provider can restore this page from the back-forward cache exactly as it
  // was left, mid-connect. A restored page starts over with both buttons ready.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(null);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  const passkey = async () => {
    setBusy("passkey");
    setError(null);
    const { data, error } = await browserAuth().auth.signInWithPasskey();
    if (error || !data.session) {
      // Backing out of the browser's prompt is also what a browser with no passkey for the site
      // reports, so it says where one comes from rather than that something failed.
      setError(
        error?.name === "NotAllowedError"
          ? PASSKEY_HOW
          : "Could not sign in with the passkey. Try again.",
      );
      setBusy(null);
      return;
    }
    window.location.assign(welcomeHref(next));
  };
  const go = async (provider: Provider) => {
    setBusy(provider);
    setError(null);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error } = await browserAuth().auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (error) throw error;
    } catch {
      setError(`Could not reach ${NAME[provider]}. Try again.`);
      setBusy(null);
    }
  };
  return (
    <VStack className="w-full">
      <VStack>
        {PROVIDERS.map((p) => (
          <Button
            key={p}
            size="large"
            onClick={() => go(p)}
            disabled={busy !== null}
            aria-busy={busy === p}
          >
            {busy === p ? (
              <ThinkingStar className="text-current" />
            ) : (
              <BrandGlyph brand={p} size="sm" />
            )}
            {busy === p ? `Connecting to ${NAME[p]}` : `Continue with ${NAME[p]}`}
          </Button>
        ))}
      </VStack>
      {/* The way in for the few who added one, so it stands as a line beneath the two that make an
        account rather than as a third button beside them. */}
      {passkeys ? (
        <Text font="caption" color="secondary" aria-busy={busy === "passkey"}>
          <TextButton font="caption" onClick={passkey} disabled={busy !== null}>
            {busy === "passkey" ? "Waiting for the passkey" : "Continue with a passkey"}
          </TextButton>
        </Text>
      ) : null}
      <Failure why={error} />
    </VStack>
  );
}
