// SPDX-License-Identifier: MIT
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { randomUUID } from "node:crypto";
const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");

async function click(url, fail = false) {
  let clicked,
    created,
    storage = {},
    injected = false;
  const chrome = {
    runtime: { getURL: (p) => "chrome-extension://example/" + p },
    action: {
      onClicked: {
        addListener: (fn) => {
          clicked = fn;
        },
      },
    },
    storage: { session: { set: async (data) => Object.assign(storage, data) } },
    tabs: {
      create: async (opts) => {
        created = opts.url;
      },
    },
    scripting: {
      executeScript: async ({ args, func }) => {
        injected = true;
        if (fail) throw Error("Denied");
        return [{ result: func(...args) }];
      },
    },
  };
  const document = {
    querySelector: (q) =>
      q === "#gsc_prf_in" ? { innerText: " Person " } : null,
    querySelectorAll: (q) =>
      q === ".gsc_a_at"
        ? Array.from({ length: 110 }, (_, i) => ({
            innerText: "  Paper " + i + "  ",
          }))
        : [],
  };
  runInNewContext(worker, {
    document,
    chrome,
    URL,
    location: { href: url },
    crypto: { randomUUID },
  });
  await clicked({ url, id: 7 });
  const key = new URL(created).searchParams.get("launch");
  assert.ok(key);
  return { injected, data: storage["launch:" + key] };
}
test("a supported Scholar profile passes the name and up to 100 titles to the extension tab", async () => {
  const { injected, data } = await click(
    "https://scholar.google.co.uk/citations?user=abc&hl=en",
  );
  assert.ok(injected);
  assert.equal(data.name, "Person");
  assert.equal(data.titles.length, 100);
  assert.equal(data.titles.at(-1), "Paper 99");
  assert.deepEqual(Object.keys(data).sort(), ["name", "titles"]);
});
test("other pages and confusing domain names never trigger extraction", async () => {
  for (const page of [
    "https://scholar.google.com/scholar?q=abc",
    "https://scholar.google.com.example.org/citations?user=abc",
    "https://scholar.google.com/citations",
    "chrome://extensions/",
  ]) {
    const { injected, data } = await click(page);
    assert.equal(injected, false);
    assert.equal(data.name, "");
  }
});
test("manual search remains available if a page blocks injection", async () => {
  const { data } = await click(
    "https://scholar.google.com/citations?user=abc",
    true,
  );
  assert.equal(data.name, "");
});
