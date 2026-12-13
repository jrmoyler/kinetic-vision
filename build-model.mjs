import { build } from "esbuild";
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
  mkdirSync,
} from "node:fs";
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
export async function buildModel(out) {
  const { execFileSync } = await import("node:child_process");
  execFileSync("python", ["engine/movenet.py", out], { stdio: "inherit" });
  const result = await build({
    entryPoints: ["movenet.js"],
    outfile: out + "/movenet.min.js",
    bundle: true,
    minify: true,
    metafile: true,
    legalComments: "eof",
  });
  const runtime = "node_modules/@tensorflow/tfjs-backend-wasm/dist";
  for (const file of readdirSync(runtime).filter((n) => n.endsWith(".wasm")))
    copyFileSync(runtime + "/" + file, out + "/" + file);
  const deps = new Set(
    Object.keys(result.metafile.inputs)
      .map((path) => path.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0])
      .filter(Boolean),
  );
  const notices = [
    "Google MoveNet MultiPose Lightning TFJS v1 · Apache 2.0",
    "https://www.kaggle.com/models/google/movenet/TfJs/multipose-lightning/1",
    "Unmodified model. TensorFlow.js bundled and minified for local inference.",
    "Apache License 2.0 text follows.",
    readFileSync("OpenCV.txt", "utf8"),
  ];
  for (const dep of deps) {
    const pkg = json(dep + "/package.json");
    notices.push(pkg.name + " " + pkg.version + " " + pkg.license);
    for (const file of readdirSync(dep).filter((n) =>
      /^(LICENSE|NOTICE)(\.\w+)?$/i.test(n),
    ))
      notices.push(readFileSync(dep + "/" + file, "utf8"));
  }
  for (const path of ["seedrandom.js", "lib/alea.js"]) {
    const header = readFileSync(
      "node_modules/seedrandom/" + path,
      "utf8",
    ).split("(function")[0];
    if (!header.includes("Permission is hereby granted"))
      throw Error("Missing MIT notice");
    notices.push(header);
  }
  writeFileSync(out + "/MODEL-NOTICES.txt", notices.join("\n\n"));
}

if (process.argv.includes("--standalone")) {
  const out = "dist-estimator";
  const allowed =
    /^(?:index\.html|movenet\.min\.js|model\.json|group1-shard[123]of3\.bin|MODEL-NOTICES\.txt|tfjs-backend-wasm(?:-simd|-threaded-simd)?\.wasm)$/;
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).some((file) => !allowed.test(file)))
    throw Error("Unexpected files in " + out);
  await buildModel(out);
  copyFileSync("estimator.html", out + "/index.html");
}
