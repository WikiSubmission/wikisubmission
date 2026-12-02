import { probeQuran } from "../../lib/health";

/**
 * The one health check: the process answers and the database it reads does too. The container's
 * health check and the monitors ask it, by the path alone, so the probe is the route itself.
 */
export const GET = () => probeQuran();
