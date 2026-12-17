"use client";

import { PageSheetProgress, useInPageSheet } from "@ws/reader";
import { PageLoading } from "../../components/page-loading";

/**
 * A page's reads are streaming in. Inside a sheet the star takes the sheet's one place for waits,
 * its center, as every wait in a sheet does; on a tab it sits where the tab will be.
 */
export default function Loading() {
  const inSheet = useInPageSheet();
  if (inSheet) return <PageSheetProgress />;
  return (
    <div className="dashboard-loading flex">
      <PageLoading screen={false} />
    </div>
  );
}
