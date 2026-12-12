import { Matrix, SingularValueDecomposition } from "ml-matrix";

// The minor singular value measures spread perpendicular to the dominant
// direction. A single painted line cannot constrain a camera homography.
export function distributed(points) {
  if (points.length < 4) return false;
  const centered = new Matrix(points).center("column");
  const svd = new SingularValueDecomposition(centered, {
    computeLeftSingularVectors: false,
    computeRightSingularVectors: false,
  });
  return svd.diagonal[1] / Math.sqrt(points.length) > 0.035;
}

const valid = (q) =>
  q?.[2] >= 0.5 && q[0] >= 0 && q[0] < 960 && q[1] >= 0 && q[1] < 540;
const limbs = [
  [5, 7, 9],
  [6, 8, 10],
  [11, 13, 15],
  [12, 14, 16],
];
const names =
  "nose leftEye rightEye leftEar rightEar leftShoulder rightShoulder leftElbow rightElbow leftWrist rightWrist leftHip rightHip leftKnee rightKnee leftAnkle rightAnkle".split(
    " ",
  );

export function angles(pose) {
  return limbs.map((ids) => {
    const [a, b, c] = ids.map((i) => pose?.[i]);
    if (![a, b, c].every(valid)) return null;
    const x = a[0] - b[0],
      y = a[1] - b[1],
      u = c[0] - b[0],
      v = c[1] - b[1];
    if (Math.min(Math.hypot(x, y), Math.hypot(u, v)) < 4) return null;
    return Math.round(
      (Math.atan2(Math.abs(x * v - y * u), x * u + y * v) * 180) / Math.PI,
    );
  });
}

// Use joint positions relative to each box so camera translations cancel.
export function mismatch(a, b) {
  let sum = 0,
    count = 0;
  for (let i = 5; i < 17; i++) {
    const p = a.pose?.[i],
      q = b.pose?.[i];
    if (!valid(p) || !valid(q)) continue;
    const dx = (p[0] / 960 - a.x) / a.h - (q[0] / 960 - b.x) / b.h;
    const dy = (p[1] / 540 - a.y) / a.h - (q[1] / 540 - b.y) / b.h;
    sum += Math.min(0.4, Math.hypot((dx * 16) / 9, dy));
    count++;
  }
  return count >= 6 ? (0.25 * sum) / count : 0;
}

export function nearHand(b, boxes) {
  return boxes.some(
    (p) =>
      !p.ball &&
      [9, 10].some((i) => {
        const q = p.pose?.[i];
        return (
          valid(q) &&
          Math.hypot(q[0] - 960 * b.x, q[1] - 540 * b.y) <
            Math.min(45, 10 + 90 * p.h)
        );
      }),
  );
}

export function rows(players) {
  const lines = [
    "seconds,slot,joint,x960,y540,confidence,usable,leftElbowDeg,rightElbowDeg,leftKneeDeg,rightKneeDeg",
  ];
  players.forEach((p, i) => {
    for (const [t, pose] of p.joints || []) {
      const degrees = angles(pose);
      pose.forEach((q, j) => {
        if ([t, ...q].every(Number.isFinite))
          lines.push(
            [t, i + 1, names[j], ...q, +valid(q), ...degrees].join(","),
          );
      });
    }
  });
  return lines.join("\n");
}

export function download(players) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([rows(players)], { type: "text/csv" }));
  a.download = "body-tracks.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function nearest(samples, t) {
  let lo = 0,
    hi = samples.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (samples[m][0] < t) lo = m + 1;
    else hi = m;
  }
  const a = samples[lo - 1],
    b = samples[lo];
  return !a || (b && b[0] - t < t - a[0]) ? b : a;
}

export function review(ctx, players, focus, t, mode, readout) {
  if (mode === "off") {
    readout.textContent = "";
    return;
  }
  readout.textContent =
    focus?.team === 2
      ? "Choose a player for joint angles."
      : "No pose near this frame for the selected player.";
  for (const player of players) {
    const active = player === focus;
    if (!active && mode !== "all") continue;
    const sample = nearest(player.joints || [], t);
    if (!sample || Math.abs(sample[0] - t) > 0.105) continue;
    const [stamp, pose] = sample;
    if (active) {
      const [l, r, k, h] = angles(pose).map((x) =>
        x === null ? "—" : x + "°",
      );
      readout.textContent =
        "#" +
        player.n +
        "   /   " +
        stamp.toFixed(2) +
        " s   /   " +
        pose.filter(valid).length +
        " of 17 joints   /   2D angles L · R   /   Elbow " +
        l +
        " · " +
        r +
        "   /   Knee " +
        k +
        " · " +
        h;
    }
    // Raster markers only. Keep the footage between landmarks unobstructed.
    pose.forEach((q, i) => {
      if (!valid(q)) return;
      const x = Math.round(q[0]),
        y = Math.round(q[1]),
        r = active ? 3 : 2;
      ctx.fillStyle = "#071018";
      ctx.fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2);
      ctx.fillStyle = active ? (i % 2 ? "#66fa53" : "#ffb261") : "#eef3ef";
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
}

export function cameraAt(camera, t) {
  if (!camera?.length) return null;
  let lo = 0, hi = camera.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (camera[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const a = camera[lo - 1], b = camera[lo];
  const row = !a || (b && b.t - t < t - a.t) ? b : a;
  return Math.abs(row.t - t) <= .105 ? row : null;
}
export { reconstruct, nearestRow, cameraTrack, combineViews } from "./stereo.mjs";
