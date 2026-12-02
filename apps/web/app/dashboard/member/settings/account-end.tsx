"use client";

import { Button, Fact, Facts, FieldDialog, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
import { NOT_DELETED } from "../../../../content/errors";
import { deleteAccount } from "./actions";

/**
 * The end of the account, as rows of a panel, both in the danger register: signing out on this
 * device, which ends the session, and deleting the account, which asks first and cannot be
 * undone. Once it is gone the browser goes to the front page, signed out.
 */
export function AccountEnd() {
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <VStack spacing="sm">
      <Facts label="Account">
        <Fact name="This device" detail={null}>
          <form action="/auth/signout" method="post">
            <Button size="small" type="submit" destructive>
              Sign out
            </Button>
          </form>
        </Fact>
        <Fact
          name="Delete account"
          detail="Your profile, settings, bookmarks, chats and favorites go with it."
        >
          <Button size="small" destructive onClick={() => setAsking(true)}>
            Delete
          </Button>
        </Fact>
      </Facts>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Delete your account?"
        note="Your account and everything kept with it are removed now. This cannot be undone."
        destructive
        busy={pending}
        error={why}
        saveLabel="Delete account"
        onSave={() =>
          start(async () => {
            try {
              const refused = await deleteAccount();
              if (refused) setWhy(refused);
              else window.location.assign("/");
            } catch {
              setWhy(NOT_DELETED);
            }
          })
        }
      />
    </VStack>
  );
}
