// Shared by the browser and isolated inference workers. Preserve RGB ordering,
// original letterbox color and exact rounding for both shipped models.
function prepareFrame(px) {
  const size = 640 * 640,
    input = new Float32Array(size * 3);
  input.fill(114 / 255);
  for (let i = 0, j = 140 * 640; i < px.length; i += 4, j++) {
    input[j] = px[i] / 255;
    input[j + size] = px[i + 1] / 255;
    input[j + size * 2] = px[i + 2] / 255;
  }
  return input;
}
async function infer(T, model, isPose) {
  let r = await model.run({
      [model.inputNames[0]]: new ort.Tensor("float32", T, [1, 3, 640, 640]),
    }),
    D = r[model.outputNames[0]].data,
    B = [];
  for (let i = 0; i < 8400; i++) {
    let score = D[4 * 8400 + i],
      ball = !isPose && D[36 * 8400 + i] > 0.066 && D[36 * 8400 + i] > score;
    if (!ball && score < 0.04) continue;
    let x = D[i],
      y = D[8400 + i],
      W = D[16800 + i],
      H = D[25200 + i],
      u = x / 640,
      v = (y + H * (ball ? 0 : 0.5) - 140) / 360;
    if (
      u < 0 ||
      u > 1 ||
      v < 0 ||
      v > 1 ||
      (!ball && H < (score >= 0.65 ? 0.07 : 0.095) * 360)
    )
      continue;
    let b = {
      x: u,
      y: v,
      w: W / 640,
      h: H / 360,
      ball,
      score: ball ? D[36 * 8400 + i] : score,
    };
    if (!ball && score < (isPose ? 0.14 : 0.24)) b.secondary = true;
    else if (isPose)
      b.pose = Array.from({ length: 17 }, (_, k) => {
        let q = (5 + 3 * k) * 8400 + i;
        return [
          Math.round(D[q] * 1.5),
          Math.round((D[q + 8400] - 140) * 1.5),
          +D[q + 16800].toFixed(3),
        ];
      });
    B.push(b);
  }
  return B;
}
