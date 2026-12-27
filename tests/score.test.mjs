// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import {
  summary,
  windowDates,
  matches,
  link,
  isFresh,
  DAY,
  mergeRows,
} from "../core.mjs";
import { candidate, load, search } from "../openalex.mjs";
import { offline } from "../sample.mjs";

const now = new Date("2026-12-26T19:00Z");
const use = (team, date = "2024-12-26") => ({
  team,
  row: { date },
  kind: "use",
});
test("rolling five years excludes the exact cutoff and future dates", () => {
  const r = summary(
    [],
    [
      use("a", "2021-12-26"),
      use("b", "2021-12-27"),
      use("c", "2026-12-26"),
      use("d", "2026-12-27"),
    ],
    now,
  );
  assert.equal(r.score, 2);
  assert.equal(r.reviewed, 2);
  assert.equal(windowDates(new Date("2024-02-29")).from, "2019-03-01");
  assert.equal(windowDates(new Date("2025-02-28")).from, "2020-02-29");
});
test("one team can have many papers and spelling case variants", () => {
  const r = summary(
    [],
    [use(" Lab   X  "), use("LAB x"), use("Lab Y"), use("Lab x", "2022-01-03")],
    now,
  );
  assert.equal(r.score, 2);
  assert.equal(r.reviewed, 4);
});
test("unassessed and zero verified uses stay distinct", () => {
  assert.equal(summary([], {}, now).score, null);
  assert.equal(summary([], [{ ...use("a"), kind: "skip" }], now).score, 0);
  assert.equal(summary([], [use("past", "2020-01-01")], now).score, null);
});
test("offline example has two teams with three uses and one exclusion", () => {
  const { scan, reviews } = offline();
  const r = summary(scan.rows, reviews);
  assert.equal(r.score, 2);
  assert.equal(r.reviewed, 4);
  assert.equal(r.uniqueLeads, 6);
});
test("a known shared author and incomplete IDs exclude first authors from the proxy", () => {
  const sources = new Map([["W1", { authors: ["A1", "A2"], title: "Study" }]]);
  const build = (id, authors) =>
    candidate(
      {
        id,
        publication_date: "2026-01-05",
        referenced_works: ["W1"],
        authorships: authors.map((a, i) => ({
          author_position: i ? "last" : "first",
          author: { id: a },
        })),
      },
      sources,
      "A1",
    );
  const rows = [
    build("W2", ["A3", "A2"]),
    build("W3", ["A1"]),
    build("W4", ["A4", null]),
    build("W5", ["A5"]),
    build("W6", ["A5"]),
  ];
  assert.deepEqual(
    rows.map((r) => r.status),
    ["shared", "shared", "unknown", "clear", "clear"],
  );
  assert.equal(summary(rows, {}, now).uniqueLeads, 1);
  assert.equal(mergeRows(rows, rows).length, 5);
});
test("titles compare locally and duplicate titles count once", () => {
  assert.equal(
    matches(
      [{ title: "The method." }, { title: "The method" }],
      ["THE method", "the method"],
    ),
    1,
  );
  assert.equal(matches([{ title: "A" }], ["B"]), 0);
});
test("stale and future caches expire and unsafe links are rejected", () => {
  assert.equal(isFresh({ fetched: 0 }, DAY - 1), true);
  assert.equal(isFresh({ fetched: 0 }, DAY), false);
  assert.equal(isFresh({ fetched: 1 }, 0), false);
  assert.equal(link("javascript:void(0)"), "");
  assert.equal(link("https://a:b@example.org"), "");
  assert.equal(link("https://example.org/"), "https://example.org/");
});
test("queries request only the expected fields and use no account credentials", async (t) => {
  let calls = [];
  t.mock.method(globalThis, "fetch", async (u, opts) => {
    assert.equal(u.origin, "https://api.openalex.org");
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.referrerPolicy, "no-referrer");
    calls.push(u);
    const results =
      calls.length === 1
        ? [{ id: "A1", display_name: "Test" }]
        : calls.length === 2
          ? [{ id: "W1", title: "A", cited_by_count: 1 }]
          : [];
    return Response.json({ results, meta: { count: results.length } });
  });
  const [person] = await search("Test");
  const scan = await load(person);
  assert.equal(scan.sourceTotal, 1);
  assert.equal(scan.total, 0);
  assert.equal(calls.length, 3);
  assert.match(
    calls[2].searchParams.get("filter"),
    /^cites:W1,from_publication_date:/,
  );
});
test("missing and rate-limited data are errors", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("", { status: 429 }),
  );
  await assert.rejects(search("Researcher"), /limited/);
});
