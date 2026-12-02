"use client";

import { useToast } from "@ws/ui";
import { RESULT_MENU } from "../../content/search";

/**
 * Sharing the page: the system's share sheet where the browser has one, else the link copied and
 * said in a toast, as a search result's menu says it (the clipboard refuses outside a secure
 * context, the address bar still holding the link). A toast outlives the menu Share was chosen
 * from, which closes at once. Dismissing the share sheet rejects too, and is not a failure worth
 * a word. `toast` is drawn by the caller.
 */
export function useShare(title: string) {
  const { toast, show } = useToast();
  const share = async () => {
    const url = window.location.href;
    if (typeof navigator.share === "function") {
      await navigator.share({ title, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      show(RESULT_MENU.linkCopied);
    } catch {
      show(RESULT_MENU.notCopied, "danger");
    }
  };
  return { share, toast };
}
