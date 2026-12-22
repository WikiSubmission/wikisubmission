import { localStore } from "./storage.ts";

/** Move a guest's list under the account before sending anything. A full browser keeps the
 * original list until there is room to save it. Only this account retries a failed upload. */
export async function importGuestList<T>(
  key: string,
  account: string,
  parse: (raw: string | null) => T[],
  send: (items: T[]) => Promise<T[]>,
): Promise<T[]> {
  const held = `${key}:import:${account}`;
  const guest = localStore.read(key, parse);
  const items = [...guest, ...localStore.read(held, parse)];
  if (!items.length) return [];
  if (guest.length) {
    if (!localStore.writeJson(held, items)) return [];
    if (!localStore.remove(key)) return [];
  }
  const original = localStore.read(held, (raw) => raw);
  const left = await send(items).catch(() => items);
  // Another tab may have finished the import or added more while this one waited.
  if (original && localStore.read(held, (raw) => raw) === original) {
    if (left.length) localStore.writeJson(held, left);
    else localStore.remove(held);
  }
  return left;
}
