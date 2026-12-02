import assert from "node:assert/strict";
import { test } from "node:test";
import { requestHref } from "./request.ts";

const none = { phone: null, email: null, instagram: null };

test("a WhatsApp group's request is a WhatsApp message with its words written", () => {
  const href = requestHref({ name: "Knowing Quran", platform: "whatsapp" }, [
    { ...none, phone: "+1 (555) 010-2000" },
  ]);
  assert.match(href, /^https:\/\/wa\.me\/15550102000\?text=Hello%2C%20I%20found%20Knowing%20Quran/);
});

test("a request goes by email, then Instagram, then to us", () => {
  const group = { name: "Study", platform: "discord" };
  assert.match(requestHref(group, [{ ...none, email: "a@b.org" }]), /^mailto:a@b\.org\?subject=/);
  assert.equal(requestHref(group, [{ ...none, instagram: "@study" }]), "https://ig.me/m/study");
  assert.match(requestHref(group, [none]), /^mailto:contact@wikisubmission\.org\?/);
});
