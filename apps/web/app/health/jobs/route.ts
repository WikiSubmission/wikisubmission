import { probeJobs } from "../../../lib/health";

export const dynamic = "force-dynamic";

/**
 * The scheduled work: notify, the AI library index and the Quran's suggestions, each recent and
 * succeeding, or 503 naming which is not. For an outside monitor.
 */
export const GET = () => probeJobs();
