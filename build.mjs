import { build } from "esbuild";
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  statSync,
  readdirSync,
} from "node:fs";
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const game = json("game.json"),
  projection = json("projection.json");
if (
  !projection.every((row) => row.length === game.players.length) ||
  projection.length !== game.players[0].k.length
)
  throw Error("Projection does not match tracking");
game.players.forEach((player, i) => {
  player.f = projection.map((row, j) => [player.k[j][0], ...row[i]]);
});
game.notes = [
  [0, "Opening possession", "Watch the spacing around the center circle."],
  [5, "Transition", "Compare the two teams’ runs into the frontcourt."],
  [12, "Half court", "Select a player to inspect their route in Skycam."],
];
writeFileSync("samples.js", "const GAME=" + JSON.stringify(game));
await build({
  entryPoints: ["arena.js"],
  outfile: "arena.min.js",
  bundle: true,
  minify: true,
});
const review = process.argv.includes("--review");
const out = review ? "dist-review" : "dist";
mkdirSync(out, { recursive: true });
if (review && readdirSync(out).some(name => /onnx|^ort[.-]|^detector/i.test(name)))
  throw Error("Unexpected model or runtime in dist-review. Use an empty directory.");
await build({
  entryPoints: ["motion.js"], outfile: out+"/motion.min.js",
  bundle: true, minify: true, globalName: "Motion"
});
const packages = ["ml-matrix","ml-array-rescale","ml-array-min","ml-array-max","is-any-array"];
writeFileSync(out+"/Motion-LICENSE.txt", packages.map(pkg =>
  pkg + "\n" + readFileSync("node_modules/" + pkg + "/LICENSE","utf8")
).join("\n"));
for (let asset of [
  "index.html",
  "samples.js",
  "arena.min.js",
  "body.bin",
  "kit.jpg",
  "sport.ttf",
  "flight.js",
  "auto.js", "detector.js", "detector-pool.js", "detector-worker.js",
  "director-film.js", "director-map.js", "director-cards.js", "director.js",
  "sideline.mp4",
  "acb.mp4",
  "opencv.js",
  "ort.wasm.min.js",
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.mjs",

  "THREE.txt",
  "OpenCV.txt",
  "AGPL.txt",
  "ONNX.txt",
  "OFL.txt",
  "SkillCorner.txt",
  "README.md",
]) {
  if (review && /^(ort[.-]|detector|ONNX)/.test(asset)) continue;
  if (review && asset === "index.html") {
    const html = readFileSync(asset,"utf8")
      .replace(/<script src="(?:ort\.|detector)[^"]*"><\/script>/g,"")
      .replace('id="scan"','id="scan" disabled')
      .replace("Auto track</button","Models excluded</button")
      .replace('id="pose"','id="pose" disabled')
      .replace("Auto track replaces the current tracks.", "Review build. Use manual marks or import authorized engine JSON. Imported detections replace tracks.");
    writeFileSync(out+"/index.html",html);
    continue;
  }
  if (!statSync(asset).size) throw Error("Missing " + asset);
  copyFileSync(asset, out + "/" + asset);
}
// Reassemble the model files before serving the static site.
if (!review) for (const model of ["pose.onnx", "yolov8n.onnx"]) {
  const bytes = Buffer.concat(["aa", "ab"].map(part => readFileSync(model + ".part" + part)));
  writeFileSync("dist/" + model, bytes);
}
