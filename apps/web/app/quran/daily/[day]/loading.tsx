import { PageSheetProgress } from "@ws/reader";

/** The sheet opens at once; this is its center while the page streams in. */
export default function Loading() {
  return <PageSheetProgress />;
}
