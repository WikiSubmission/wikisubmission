/*
 * The browser's storage, read and written so that a browser which refuses it (private browsing, a
 * full quota, a policy) never throws: a read answers as if nothing was kept, and a write or a
 * removal says whether it took. On the server there is no storage, which reads the same way.
 */

type Kind = "local" | "session";

const storageOf = (kind: Kind): Storage =>
  kind === "local" ? window.localStorage : window.sessionStorage;

function storeOf(kind: Kind) {
  return {
    /**
     * What `parse` makes of the string kept under `key`: null where nothing is kept or storage is
     * refused. A `parse` that throws on what it is given answers as it does for nothing kept.
     */
    read<T>(key: string, parse: (raw: string | null) => T): T {
      let raw: string | null = null;
      try {
        raw = storageOf(kind).getItem(key);
      } catch {
        return parse(null);
      }
      try {
        return parse(raw);
      } catch {
        return parse(null);
      }
    },
    /**
     * What `validate` makes of the JSON kept under `key`: null where nothing is kept, storage is
     * refused or the string is not JSON. A `validate` that throws answers as it does for null.
     */
    readJson<T>(key: string, validate: (data: unknown) => T): T {
      return this.read(key, (raw) => validate(raw === null ? null : JSON.parse(raw)));
    },
    /** Keeps `value` under `key`; false where storage refused it. */
    write(key: string, value: string): boolean {
      try {
        storageOf(kind).setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    /** Keeps `value` under `key` as JSON; false where storage refused it or it has no JSON. */
    writeJson(key: string, value: unknown): boolean {
      try {
        storageOf(kind).setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    /** Forgets what is kept under `key`; false where storage refused. */
    remove(key: string): boolean {
      try {
        storageOf(kind).removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** What this browser keeps until it is cleared. */
export const localStore = storeOf("local");
/** What this tab keeps until it is closed. */
export const sessionStore = storeOf("session");
