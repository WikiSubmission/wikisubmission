// What a round is counted as when it does not end in a whole reply. The client's retry and the
// settlement of each path are checked through the handler, in index_test.ts.
import { assertEquals } from "@std/assert";
import { spendReservation } from "./allowances.ts";
import { stoppedSpend } from "./claude.ts";

Deno.test("a stopped round is never counted below what was reported nor above what was reserved", () => {
  const body = { model: "claude-haiku-5-5", max_tokens: 1000, messages: [] };
  // The provider's own count stands over the estimate from the text.
  assertEquals(stoppedSpend(body, { input_tokens: 1000, output_tokens: 400 }, 30), 300);
  assertEquals(stoppedSpend(body, { input_tokens: 1000, output_tokens: 1 }, 300), 150);
  // A count beyond the request's room is held to the reservation.
  assertEquals(
    stoppedSpend(body, { input_tokens: 1000, output_tokens: 9_000_000 }, 0),
    spendReservation(body),
  );
  assertEquals(stoppedSpend(body, {}, 0), spendReservation({ ...body, max_tokens: 0 }));
});
