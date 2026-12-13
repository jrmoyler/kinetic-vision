// Evaluate only the live tracker’s short-horizon motion prior on oracle history.
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {pathToFileURL} from "node:url";

const {width, height, samples} = JSON.parse(readFileSync(new URL("tracking_pass.json", import.meta.url)));
const context = {
  initArena: () => new Promise(() => {}),
  document: {createElement: () => ({})},
  $: () => ({}),
};
runInNewContext(readFileSync(new URL("../auto.js", import.meta.url), "utf8"), context);
const point = ([_, t, x, y]) => ({t, x: x/width, y: y/height});
const rounded = n => Number(n.toFixed(2));
const median = a => {
  const sorted = [...a].sort((x, y) => x - y);
  return rounded((sorted[Math.floor(a.length/2)] + sorted[Math.floor((a.length-1)/2)]) / 2);
};

export function prediction(horizon, predict = context.predictBall) {
  const errors = [], stationary = [];
  for (let i = 1; i+horizon < samples.length; i++) {
    const history = samples.slice(i-1, i+1).map(point);
    const [, t, x, y] = samples[i+horizon];
    const result = predict(history, t, null);
    if (!result) continue;
    errors.push(Math.hypot(x-result[0]*width, y-result[1]*height));
    stationary.push(Math.hypot(x-samples[i][2], y-samples[i][3]));
  }
  return {
    horizon, targets: samples.length-1-horizon, returned: errors.length,
    medianPx: errors.length ? median(errors) : null,
    lastPointMedianPx: errors.length ? median(stationary) : null,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify([1, 3, 6].map(h => prediction(h)), null, 2));
