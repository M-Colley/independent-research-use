// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { updateReview } from "../reviews.mjs";

const key = "decision:A1:W2";
const row = { id: "W2", date: "2026-03-15" };
const use = {
  kind: "use",
  row,
  source: "W1",
  team: "Lab A",
  url: "https://example.org/paper",
  note: "The methods section cites the dataset.",
};
const skip = { kind: "skip", row };

function sharedStorage() {
  const data = {};
  const local = {
    async get(k) {
      return Object.hasOwn(data, k) ? { [k]: structuredClone(data[k]) } : {};
    },
    async set(values) {
      Object.assign(data, structuredClone(values));
    },
    async remove(k) {
      delete data[k];
    },
  };
  const queues = new Map();
  const locks = {
    request(name, callback) {
      const previous = queues.get(name) ?? Promise.resolve();
      const result = previous.then(() => callback({ name }));
      queues.set(
        name,
        result.catch(() => {}),
      );
      return result;
    },
  };
  return {
    read: async () => (await local.get(key))[key],
    update: (expected, next) => updateReview(local, key, expected, next, locks),
  };
}

test("a reviewer can create, edit, undo and recreate a decision", async () => {
  const { read, update } = sharedStorage();
  assert.equal(await update(undefined, use), true);
  assert.deepEqual(await read(), use);
  const edited = { ...use, note: "The authors reused the dataset on page 6." };
  assert.equal(await update(await read(), edited), true);
  assert.deepEqual(await read(), edited);
  assert.equal(await update(edited, null), true);
  assert.equal(await read(), undefined);
  assert.equal(await update(null, skip), true);
  assert.deepEqual(await read(), skip);
});

test("only one concurrent decision succeeds for a new paper", async () => {
  const { read, update } = sharedStorage();
  const outcomes = await Promise.all([
    update(null, use),
    update(undefined, skip),
  ]);
  assert.deepEqual(outcomes.toSorted(), [false, true]);
  assert.deepEqual(await read(), outcomes[0] ? use : skip);
});

test("a stale tab cannot replace verified evidence with a skip", async () => {
  const { read, update } = sharedStorage();
  const stale = await read();
  assert.equal(await update(null, use), true);
  assert.equal(await update(stale, skip), false);
  assert.deepEqual(await read(), use);
});

test("a stale tab cannot undo or overwrite a more recent edit", async () => {
  const { read, update } = sharedStorage();
  assert.equal(await update(null, use), true);
  const stale = await read();
  const edited = { ...use, note: "The authors cite the dataset on page 9." };
  assert.equal(await update(use, edited), true);
  assert.equal(await update(stale, null), false);
  assert.deepEqual(await read(), edited);
  assert.equal(await update(stale, { ...use, team: "Lab B" }), false);
  assert.deepEqual(await read(), edited);
});
