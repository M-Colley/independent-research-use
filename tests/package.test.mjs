// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("manifest.json", root), "utf8"),
);

test("the manifest limits persistent access to OpenAlex", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.host_permissions, ["https://api.openalex.org/*"]);
  assert.deepEqual(manifest.permissions.toSorted(), [
    "activeTab",
    "scripting",
    "storage",
  ]);
});

test("the extension includes its worker, interface and sized icons", async () => {
  for (const file of [
    manifest.background.service_worker,
    "index.html",
    "style.css",
    "app.mjs",
  ]) {
    assert.ok((await readFile(new URL(file, root))).length, file);
  }
  assert.deepEqual(manifest.action.default_icon, manifest.icons);
  for (const [size, file] of Object.entries(manifest.icons)) {
    const png = await readFile(new URL(file, root));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), Number(size));
    assert.equal(png.readUInt32BE(20), Number(size));
  }
});
