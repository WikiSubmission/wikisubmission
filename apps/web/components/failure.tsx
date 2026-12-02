"use client";

import { useToast } from "@ws/ui";
import { type ReactNode, useEffect } from "react";

/**
 * Why an act did not happen, said as a toast at the foot of the window in the danger tone, in
 * place of a line of red words beside the control: it is seen wherever the reader is looking,
 * moves nothing on the page as it comes and goes, and leaves by itself. Give it the reason a
 * control already keeps (`why`); each new reason is said once, and none says nothing. Not for a
 * dialog's own field, whose reason stays in the dialog above the page, nor for a state the page
 * shows (a file that could not be read, a count of what is missing), which is not news.
 */
export function Failure({ why }: { why: ReactNode }) {
  const { toast, show } = useToast();
  useEffect(() => {
    if (why) show(why, "danger");
  }, [why, show]);
  return toast;
}
