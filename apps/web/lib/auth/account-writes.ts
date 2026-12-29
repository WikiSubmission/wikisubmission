/** Serialize changes to one item. On failure restore the last accepted value, even
 * when several optimistic changes failed together. Different accounts never share a queue. */
export class AccountWrites<T> {
  private tails = new Map<string, Promise<{ accepted: T; ok: boolean }>>();

  private tokenFor: (account: string) => Promise<string | null>;
  constructor(tokenFor: (account: string) => Promise<string | null>) {
    this.tokenFor = tokenFor;
  }

  async send(
    account: string,
    item: string,
    prior: T,
    next: T,
    write: (token: string) => PromiseLike<{ error: unknown }>,
  ) {
    const key = JSON.stringify([account, item]);
    const previous = this.tails.get(key);
    const sent = (async () => {
      const accepted = previous ? (await previous).accepted : prior;
      try {
        const token = await this.tokenFor(account);
        if (token && !(await write(token)).error) return { accepted: next, ok: true };
      } catch {
        // A lost session or connection leaves the previous value in place.
      }
      return { accepted, ok: false };
    })();
    this.tails.set(key, sent);
    const result = await sent;
    const latest = this.tails.get(key) === sent;
    if (latest) this.tails.delete(key);
    return { ...result, latest };
  }
}
