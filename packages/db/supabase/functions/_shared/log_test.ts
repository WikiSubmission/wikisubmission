import { assertEquals } from "@std/assert";
import { warn } from "./log.ts";

Deno.test("a warning is one line of JSON with its level, its event and what the failure said", () => {
  const lines: string[] = [];
  const real = console.warn;
  console.warn = (line: string) => lines.push(line);
  try {
    warn("ai spend settlement", new Error("timeout"));
    warn("sections", "no rows");
    warn("ai index: the run was not recorded");
  } finally {
    console.warn = real;
  }
  assertEquals(
    lines.map((l) => JSON.parse(l)),
    [
      { message: "ai spend settlement: timeout", level: "warn", event: "ai spend settlement" },
      { message: "sections: no rows", level: "warn", event: "sections" },
      {
        message: "ai index: the run was not recorded",
        level: "warn",
        event: "ai index: the run was not recorded",
      },
    ],
  );
});
