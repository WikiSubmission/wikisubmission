import { PageSheetProgress } from "@ws/reader";
import { Button, EmptyState } from "@ws/ui";
import { RETRY_LINE, TRY_AGAIN } from "../../../../content/errors";

/** A read on its way: the star in the sheet's center, as every page waits in it. */
export const Waiting = () => <PageSheetProgress />;

/** A read that failed, and the way to ask again. */
export const Failed = ({ retry }: { retry: () => void }) => (
  <EmptyState action={<Button onClick={retry}>{TRY_AGAIN}</Button>}>{RETRY_LINE}</EmptyState>
);
