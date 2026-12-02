/**
 * A small guard before a paid lookup, per caller and across the process, each a minute long. It
 * holds one process only; the provider's request quotas cap spend across replicas.
 */
export class GeocodingLimit {
  private callers = new Map<string, { count: number; until: number }>();
  private count = 0;
  private until = 0;

  private perCaller: number;
  private total: number;
  constructor(perCaller = 6, total = 60) {
    this.perCaller = perCaller;
    this.total = total;
  }

  take(caller: string, now = Date.now()): boolean {
    if (now >= this.until) {
      this.count = 0;
      this.until = now + 60000;
      this.callers.clear();
    }
    const state = this.callers.get(caller) ?? { count: 0, until: this.until };
    if (state.count >= this.perCaller || this.count >= this.total) return false;
    state.count++;
    this.count++;
    this.callers.set(caller, state);
    return true;
  }
}
