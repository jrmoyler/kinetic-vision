// Byte-level distribution audit. The reference lives outside the served tree.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function checkPackage(directory, expected) {
  if (!lstatSync(directory).isDirectory())
    throw Error("Expected a real directory");
  const entries = readdirSync(directory, { withFileTypes: true });
  for (const item of entries) {
    if (!item.isFile() || !Object.hasOwn(expected, item.name))
      throw Error("Unreviewed file or link in estimator package: " + item.name);
  }
  for (const [name, hash] of Object.entries(expected)) {
    const bytes = readFileSync(join(directory, name));
    if (createHash("sha256").update(bytes).digest("hex") !== hash)
      throw Error("Changed estimator asset requires review: " + name);
  }
  return entries.length;
}

export function checkEstimator(directory) {
  const inventory = JSON.parse(
    readFileSync(new URL("./license-estimator.json", import.meta.url), "utf8"),
  );
  return checkPackage(directory, inventory);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const count = checkEstimator(process.argv[2] || "dist-estimator");
  console.log(
    count +
      " files match the standalone estimator inventory. Distribution rights remain subject to review.",
  );
}
