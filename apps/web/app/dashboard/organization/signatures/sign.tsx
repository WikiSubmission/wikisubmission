"use client";

import { Button, HStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { signDocument } from "./actions";

/** The director's own signature on a document's text as it stands. A refusal is said beside it. */
export function Sign({ document, title }: { document: string; title: string }) {
  const router = useRouter();
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sign = () =>
    start(async () => {
      const failed = await signDocument(document).catch(() => NOT_SAVED_SHORT);
      setWhy(failed);
      if (!failed) router.refresh();
    });
  return (
    <HStack spacing="xs">
      {why ? <Failure why={why} /> : null}
      <Button variant="primary" disabled={pending} onClick={sign} aria-label={`Sign the ${title}`}>
        Sign
      </Button>
    </HStack>
  );
}
