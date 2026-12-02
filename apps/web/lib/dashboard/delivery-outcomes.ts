/** Outcomes due in the last day. Pending and cancelled deliveries are not outcomes here. */
export function deliveryOutcomes(totals: { sent: number; failed: number; missed: number }) {
  const total = totals.sent + totals.failed + totals.missed;
  const percent = total ? (totals.failed / total) * 100 : 0;
  return {
    total,
    failedShare: total ? (percent > 0 && percent < 0.1 ? "<0.1%" : `${percent.toFixed(1)}%`) : null,
  };
}
