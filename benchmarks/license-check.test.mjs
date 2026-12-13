import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPackage } from "./license-check.mjs";

test("distribution audit rejects missing or modified notices and extra assets", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kv-review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const name = "MODEL-NOTICES.txt";
  const inventory = {
    [name]: createHash("sha256").update("notice").digest("hex"),
  };
  assert.throws(() => checkPackage(dir, inventory), /ENOENT/);
  writeFileSync(join(dir, name), "notice");
  assert.equal(checkPackage(dir, inventory), 1);
  writeFileSync(join(dir, "studio.js"), "");
  assert.throws(() => checkPackage(dir, inventory), /Unreviewed/);
  rmSync(join(dir, "studio.js"));
  writeFileSync(join(dir, name), "changed");
  assert.throws(() => checkPackage(dir, inventory), /Changed/);
  if (process.platform !== "win32") {
    rmSync(join(dir, name));
    symlinkSync("other", join(dir, name));
    assert.throws(() => checkPackage(dir, inventory), /Unreviewed/);
  }
});
