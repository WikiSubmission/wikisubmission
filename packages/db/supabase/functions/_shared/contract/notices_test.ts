import { assertEquals } from "@std/assert";
import { describeNoticeAudience, readNoticeAudience } from "./notices.ts";

const id = "00000000-0000-4000-8000-000000000071";

Deno.test("a notice for people chosen by name keeps them, as members", () => {
  assertEquals(readNoticeAudience({ people: [id, id], platforms: ["web"] }), {
    audience: { people: [id], who: "members", platforms: ["web"] },
  });
  assertEquals(readNoticeAudience({ people: [] }), {
    problem: "Choose someone to show it to.",
  });
  assertEquals(readNoticeAudience({ people: ["someone"] }), { problem: "No such person." });
  assertEquals(readNoticeAudience({ who: "guests", people: [id] }), {
    problem: "People chosen by name are members.",
  });
});

Deno.test("a notice's audience names its people where their names are given", () => {
  assertEquals(describeNoticeAudience({ people: [id] }), "1 person by name");
  assertEquals(describeNoticeAudience({ people: [id] }, ["Sarim"]), "Sarim");
  assertEquals(describeNoticeAudience({ role: "developer" }), "Developers and above");
});

Deno.test("a notice keeps a range of versions for each app, and says whose each is", () => {
  const audience = { versions: { min: "4.0" }, android_versions: { max: "1.3" } };
  assertEquals(readNoticeAudience(audience), { audience });
  assertEquals(
    describeNoticeAudience(audience),
    "Everyone, iPhone 4.0 and later, Android 1.3 and earlier",
  );
  assertEquals(
    describeNoticeAudience({ platforms: ["android"], android_versions: { max: "1.3" } }),
    "Everyone, Android app, app 1.3 and earlier",
  );
  assertEquals(readNoticeAudience({ android_versions: { min: "2", max: "1" } }), {
    problem: "The least version is above the greatest.",
  });
});
