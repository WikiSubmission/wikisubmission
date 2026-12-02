import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { listDriveFolder } from "./drive.ts";

const folder = { key: "k", folder: "f", orderBy: "name desc" };

const file = (n: number) => ({
  id: `id${n}`,
  name: `2026-0${n}.pdf`,
  modifiedTime: `2026-0${n}-15T10:00:00.000Z`,
  webViewLink: `https://drive.google.com/file/d/id${n}/view`,
});

/** A Drive that answers the given bodies in turn, recording what it was asked. */
const drive = (...answers: Array<{ status?: number; body: unknown }>) => {
  const asked: URL[] = [];
  const get = (async (input: string | URL | Request) => {
    asked.push(new URL(String(input)));
    const next = answers.shift();
    if (!next) throw new Error("asked once too often");
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
  }) as typeof fetch;
  return { get, asked };
};

describe("listDriveFolder", () => {
  test("names lose their extension and dates their time", async () => {
    const { get } = drive({ body: { files: [file(4)] } });
    assert.deepEqual(await listDriveFolder(folder, get), [
      {
        id: "id4",
        name: "2026-04",
        modified: "2026-04-15",
        href: "https://drive.google.com/file/d/id4/view",
      },
    ]);
  });

  test("follows every page, in the order asked", async () => {
    const { get, asked } = drive(
      { body: { files: [file(5)], nextPageToken: "two" } },
      { body: { files: [file(4)] } },
    );
    const files = await listDriveFolder(folder, get);
    assert.deepEqual(
      files.map((f) => f.name),
      ["2026-05", "2026-04"],
    );
    assert.equal(asked[0]?.searchParams.get("orderBy"), "name desc");
    assert.equal(asked[0]?.searchParams.get("pageToken"), null);
    assert.equal(asked[1]?.searchParams.get("pageToken"), "two");
  });

  test("an empty folder is an empty list", async () => {
    const { get } = drive({ body: {} });
    assert.deepEqual(await listDriveFolder(folder, get), []);
  });

  test("a failed answer throws rather than reading as an empty folder", async () => {
    const { get } = drive({ status: 500, body: { error: "backend" } });
    await assert.rejects(listDriveFolder(folder, get), /Drive answered 500/);
  });

  test("a malformed answer throws", async () => {
    const { get } = drive({ body: { files: [{ id: "x" }] } });
    await assert.rejects(listDriveFolder(folder, get));
  });
});
