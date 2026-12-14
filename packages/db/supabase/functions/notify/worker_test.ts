import { assertEquals } from "@std/assert";
import { decide, deliverPass, planPass, sameOwnership, tally } from "./worker.ts";

const now = new Date("2026-10-12T12:00:00Z");
const open = { attempts: 1, expires_at: "2026-10-12T12:10:00Z" };

Deno.test("a send's outcome decides its delivery, and only a gone device is disabled", () => {
  assertEquals(decide({ kind: "sent" }, open, now), { status: "sent" });
  const gone = decide({ kind: "invalid", reason: "Unregistered" }, open, now);
  assertEquals(gone.status, "failed");
  assertEquals(gone.disable, "Unregistered");
  assertEquals(decide({ kind: "failed", reason: "too big" }, open, now).disable, undefined);
  // Ours to fix: retried later, never blamed on the device.
  const ours = decide({ kind: "config", reason: "TopicDisallowed" }, open, now);
  assertEquals(ours.status, "retry");
  assertEquals(ours.disable, undefined);
});

Deno.test("a busy service is tried again with more room each time, until the window closes", () => {
  const first = decide({ kind: "retry", reason: "503" }, open, now);
  assertEquals(first.retryAt?.toISOString(), "2026-10-12T12:00:30.000Z");
  const second = decide({ kind: "retry", reason: "503" }, { ...open, attempts: 2 }, now);
  assertEquals(second.retryAt?.toISOString(), "2026-10-12T12:02:00.000Z");
  const asked = decide({ kind: "retry", reason: "429", after: 240 }, open, now);
  assertEquals(asked.retryAt?.toISOString(), "2026-10-12T12:04:00.000Z");
  const late = decide(
    { kind: "retry", reason: "503" },
    { attempts: 3, expires_at: "2026-10-12T12:03:00Z" },
    now,
  );
  assertEquals(late.status, "missed");
});

/** A database double: one claimed delivery, one device, and a finish that answers as told. */
function fakeDb(
  finish: { data: unknown; error: { message: string } | null },
  owners: { planned?: string | null; device?: string | null } = {},
  finished: unknown[] = [],
) {
  let claims = 0;
  const delivery = {
    id: "d1",
    device_id: "e1",
    stream: "prayer.fajr",
    key: "k",
    test: false,
    attempts: 1,
    claimed_at: "2026-10-12T12:00:00Z",
    expires_at: "2099-01-01T00:00:00Z",
    payload: { title: "t", body: "b" },
    owned_since: owners.planned ?? null,
  };
  const device = {
    id: "e1",
    user_id: null,
    kind: "web",
    address: "https://fcm.googleapis.com/x",
    keys: { p256dh: "x", auth: "y" },
    environment: null,
    enabled: true,
    disabled_at: null,
    owned_since: owners.device ?? null,
  };
  // A stub of the client with only the calls the pass makes, so its shape is not the client's.
  // deno-lint-ignore no-explicit-any
  // biome-ignore lint/suspicious/noExplicitAny: the stub above
  const db: any = {
    rpc: (name: string, args: unknown) => {
      if (name !== "claim_notification_deliveries") finished.push(args);
      return Promise.resolve(
        name === "claim_notification_deliveries"
          ? { data: claims++ === 0 ? [delivery] : [], error: null }
          : finish,
      );
    },
    from: () => ({
      select: () => ({ in: () => Promise.resolve({ data: [device], error: null }) }),
      update: () => {
        const chain = {
          eq: () => chain,
          select: () => Promise.resolve({ data: [{ id: "e1" }], error: null }),
        };
        return chain;
      },
    }),
  };
  return db;
}

const okSender = { send: () => Promise.resolve({ kind: "sent" as const }) };

Deno.test("a completion that fails is an error of the pass, not a sent notification", async () => {
  const t = tally();
  await deliverPass(fakeDb({ data: null, error: { message: "boom" } }), { web: okSender }, [], t);
  assertEquals(t.sent, 0);
  assertEquals(t.errors.length, 1);
});

Deno.test("a completion that finds nothing to finish is an error too", async () => {
  const t = tally();
  await deliverPass(fakeDb({ data: false, error: null }), { web: okSender }, [], t);
  assertEquals(t.sent, 0);
  assertEquals(t.errors.length, 1);
});

Deno.test("a delivery planned for the device's last owner is cancelled, never sent", async () => {
  const t = tally();
  const finished: { p_outcome?: string }[] = [];
  let sent = 0;
  const counting = {
    send: () => {
      sent++;
      return Promise.resolve({ kind: "sent" as const });
    },
  };
  await deliverPass(
    fakeDb(
      { data: true, error: null },
      { planned: "2026-10-12T09:00:00Z", device: "2026-10-12T11:30:00Z" },
      finished,
    ),
    { web: counting },
    [],
    t,
  );
  assertEquals(sent, 0);
  assertEquals(
    finished.map((f) => f.p_outcome),
    ["cancelled"],
  );
});

Deno.test("an ownership is the same however its time is written, and unknown is the present one", () => {
  assertEquals(sameOwnership("2026-10-12T09:00:00Z", "2026-10-12T09:00:00+00:00"), true);
  assertEquals(sameOwnership(null, "2026-10-12T09:00:00Z"), true);
  assertEquals(sameOwnership("2026-10-12T09:00:00Z", "2026-10-12T09:00:01Z"), false);
});

Deno.test("a completion that lands counts the send", async () => {
  const t = tally();
  await deliverPass(fakeDb({ data: true, error: null }), { web: okSender }, [], t);
  assertEquals(t.sent, 1);
  assertEquals(t.errors, []);
});

/** A chainable stand-in for a select: every filter returns itself, and awaiting it gives `rows`. */
function rowsOf(rows: unknown[]) {
  const q: Record<string, unknown> = {};
  for (const name of ["select", "eq", "is", "in", "like", "not", "order", "range", "gte", "lte"])
    q[name] = () => q;
  // biome-ignore lint/suspicious/noThenProperty: the client's query builder is awaited as a thenable
  q.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({ data: rows, error: null }).then(resolve);
  return q;
}

const guest = (id: string, time_zone: string) => ({
  id,
  user_id: null,
  kind: "web",
  address: "https://fcm.googleapis.com/x",
  keys: null,
  environment: null,
  hour12: true,
  locale: "en-US",
  enabled: true,
  disabled_at: null,
  settings: {},
  place_label: "Tucson",
  latitude: 32.2226,
  longitude: -110.9747,
  time_zone,
  plan_hash: null,
});

Deno.test("one device whose zone the runtime refuses is an error, and the rest are planned", async () => {
  // pg_timezone_names lists `posix/` and `right/` names, which Intl refuses; Node refuses
  // `Factory` too, though Deno's ICU takes it.
  const devices = [
    guest("a", "America/Phoenix"),
    guest("b", "posix/America/Phoenix"),
    guest("c", "America/Phoenix"),
  ];
  const planned: string[] = [];
  const db = {
    from: (table: string) => rowsOf(table === "notification_devices" ? devices : []),
    rpc: (_name: string, args: { p_device: string }) => {
      planned.push(args.p_device);
      return Promise.resolve({ data: 1, error: null });
    },
  } as never;
  const t = tally();
  await planPass(db, new Date("2026-10-12T07:30:00Z"), [], t);
  assertEquals(planned, ["a", "c"]);
  assertEquals(t.planned, 2);
  assertEquals(t.errors.length, 1);
  assertEquals(t.errors[0]?.startsWith("plan b: "), true);
});

/**
 * A delivery pass whose sender finds the device gone, recording the writes it makes: the device's
 * row still at the address sent to, registered again meanwhile, or a write the database refuses.
 */
async function goneDevice(row: "matches" | "registered again" | "refused") {
  const writes: Array<{ table: string; values: Record<string, unknown>; where: unknown[] }> = [];
  const finished: unknown[] = [];
  const db = fakeDb({ data: true, error: null });
  const rpc = db.rpc;
  db.rpc = (name: string, args: unknown) => {
    if (name !== "claim_notification_deliveries") finished.push(args);
    return rpc(name, args);
  };
  const from = db.from;
  db.from = (table: string) => {
    if (table !== "notification_deliveries" && table !== "notification_devices") return from(table);
    return {
      ...from(table),
      update: (values: Record<string, unknown>) => {
        const write = { table, values, where: [] as unknown[] };
        writes.push(write);
        const chain = {
          eq: (...args: unknown[]) => {
            write.where.push(args);
            return chain;
          },
          // The device's row matches while its address is still the one sent to.
          select: () =>
            Promise.resolve(
              table === "notification_devices" && row === "refused"
                ? { data: null, error: { message: "timeout" } }
                : {
                    data:
                      table === "notification_devices" && row === "registered again"
                        ? []
                        : [{ id: "e1" }],
                    error: null,
                  },
            ),
          // biome-ignore lint/suspicious/noThenProperty: the client's query builder is awaited as a thenable
          then: (resolve: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, error: null }).then(resolve),
        };
        return chain;
      },
    };
  };
  const gone = {
    send: () => Promise.resolve({ kind: "invalid" as const, reason: "Unregistered" }),
  };
  const t = tally();
  await deliverPass(db, { web: gone }, [], t);
  return { t, writes, finished };
}

Deno.test("a gone device is disabled, forgotten and its pending deliveries cancelled", async () => {
  const { t, writes } = await goneDevice("matches");
  assertEquals(t.disabled, 1);
  assertEquals(t.failed, 1);
  const off = writes.find((w) => w.table === "notification_devices");
  assertEquals(off?.values.disabled_reason, "Unregistered");
  assertEquals(off?.values.keys, null);
  assertEquals(off?.values.address, "gone:e1");
  const cancelled = writes.find((w) => w.table === "notification_deliveries");
  assertEquals(cancelled?.values, { status: "cancelled" });
  assertEquals(cancelled?.where, [
    ["device_id", "e1"],
    ["status", "pending"],
  ]);
  const devicesWrite = writes.find((w) => w.table === "notification_devices");
  assertEquals(devicesWrite?.where.at(-1), ["address", "https://fcm.googleapis.com/x"]);
});

Deno.test("a device registered again while its old address failed keeps the new one", async () => {
  const { t, writes, finished } = await goneDevice("registered again");
  assertEquals(t.disabled, 0);
  assertEquals(t.retried, 1);
  assertEquals(
    writes.filter((w) => w.table === "notification_deliveries" && w.values.status === "cancelled"),
    [],
  );
  // Finished through the database's function, under the claim this pass held.
  const completed = finished[0] as Record<string, unknown>;
  assertEquals(finished.length, 1);
  assertEquals(
    [completed.p_delivery, completed.p_claimed_at, completed.p_outcome],
    ["d1", "2026-10-12T12:00:00Z", "retry"],
  );
});

Deno.test("a device the database would not let go keeps its other deliveries", async () => {
  const { t, writes } = await goneDevice("refused");
  assertEquals(t.disabled, 0);
  assertEquals(t.failed, 1);
  assertEquals(t.errors, ["disable e1: timeout"]);
  assertEquals(
    writes.filter((w) => w.table === "notification_deliveries"),
    [],
  );
});

/** A database double that hands out `total` due deliveries, `size` to a claim, and counts. */
function queueDb(total: number) {
  let left = total;
  const claims: number[] = [];
  const finished: string[] = [];
  // deno-lint-ignore no-explicit-any
  // biome-ignore lint/suspicious/noExplicitAny: a stub with only the calls the pass makes
  const db: any = {
    rpc: (name: string, args: { p_size: number; p_delivery: string }) => {
      if (name !== "claim_notification_deliveries") {
        finished.push(args.p_delivery);
        return Promise.resolve({ data: true, error: null });
      }
      const take = Math.min(left, args.p_size);
      claims.push(take);
      const batch = Array.from({ length: take }, (_, i) => ({
        id: `d${left - i}`,
        device_id: "e1",
        stream: "prayer.dawn",
        key: `k${left - i}`,
        test: false,
        attempts: 1,
        claimed_at: "2026-10-12T12:00:00Z",
        expires_at: "2099-01-01T00:00:00Z",
        payload: { title: "t", body: "b" },
      }));
      left -= take;
      return Promise.resolve({ data: batch, error: null });
    },
    from: () => ({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [
              {
                id: "e1",
                user_id: null,
                kind: "web",
                address: "a",
                keys: null,
                enabled: true,
                disabled_at: null,
              },
            ],
            error: null,
          }),
      }),
    }),
  };
  return { db, claims, finished };
}

Deno.test("a pass claims batch after batch until a claim returns nothing", async () => {
  const { db, claims, finished } = queueDb(120);
  const t = tally();
  await deliverPass(db, { web: okSender }, [], t);
  assertEquals(claims, [50, 50, 20, 0]);
  assertEquals(t.sent, 120);
  assertEquals(new Set(finished).size, 120);
  assertEquals(t.errors, []);
});

Deno.test("a pass told to stop ends after the batch it holds, never mid-batch", async () => {
  const { db, claims } = queueDb(120);
  const t = tally();
  await deliverPass(db, { web: okSender }, [], t, undefined, () => false);
  assertEquals(claims, [50]);
  assertEquals(t.sent, 50);
});

Deno.test("a batch is sent a few at a time, and one send that throws does not stop the rest", async () => {
  const { db } = queueDb(30);
  let open = 0;
  let most = 0;
  let n = 0;
  const slow = {
    send: async () => {
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 1));
      open--;
      if (++n === 7) throw new Error("socket closed");
      return { kind: "sent" as const };
    },
  };
  const t = tally();
  await deliverPass(db, { web: slow }, [], t);
  assertEquals(most, 10);
  // The one that threw is tried again inside its window, as any busy service's is.
  assertEquals([t.sent, t.retried], [29, 1]);
});
