let cal = null,
  running = false,
  stop = false;
const say = (s) => ($("msg").textContent = s);
function calibrate(point, film) {
  if ((cal.length % 2 === 0) !== film)
    return say(
      film
        ? "Now tap the corresponding map location"
        : "Tap a landmark on film first",
    );
  cal.push(point);
  if (cal.length === 8) {
    try {
      let H = solve(cal);
      snap();
      data.H = H;
      data.anchors = (data.anchors || []).filter(
        (a) => Math.abs(a.t - time()) > 0.08,
      );
      data.anchors.push({ t: time(), H });
      say(
        "Anchor saved at " +
          fmt(time()) +
          ". Add another or rewind to the first anchor and scan.",
      );
    } catch {
      say(
        "Degenerate points. Choose four widely separated, non-collinear landmarks.",
      );
    }
    cal = null;
    return;
  }
  say(
    film
      ? "Tap the matching spot on the map."
      : "Tap film landmark " + (1 + cal.length / 2) + " of 4.",
  );
}
function solve(a) {
  let M = [];
  for (let i = 0; i < 8; i += 2) {
    let [x, y] = a[i],
      [X, Y] = a[i + 1];
    M.push(
      [x, y, 1, 0, 0, 0, -X * x, -X * y, X],
      [0, 0, 0, x, y, 1, -Y * x, -Y * y, Y],
    );
  }
  for (let i = 0; i < 8; i++) {
    let k = i;
    for (let j = i + 1; j < 8; j++)
      if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j;
    [M[i], M[k]] = [M[k], M[i]];
    let d = M[i][i];
    if (Math.abs(d) < 1e-9) throw Error();
    M[i] = M[i].map((n) => n / d);
    for (let j = 0; j < 8; j++)
      if (i !== j) M[j] = M[j].map((n, h) => n - M[j][i] * M[i][h]);
  }
  return M.map((r) => r[8]);
}
function project(H, x, y) {
  let [a, b, c, d, e, f, g, h] = H,
    w = g * x + h * y + 1;
  return [(a * x + b * y + c) / w, (d * x + e * y + f) / w];
}
initArena($("webgl"))
  .then(() => {
    $("orbit").classList.add("ready");
    $("webgl").hidden = false;
    $("gpu").textContent = "3D • estimated poses";
    last = "";
  })
  .catch((e) => {
    console.error(e);
    $("gpu").textContent = "2D fallback • WebGL unavailable";
  });
// Normalized image-to-floor transforms. Estimate current-to-previous motion on background features.
// Solve in stage pixels so horizontal and vertical errors have the same units.
// Pan, roll and uniform zoom only need four parameters. Use a Cauchy-weighted
// similarity when it explains the RANSAC inliers as well as the full warp.
// This limits projective drift when the corners have little visual support.
function stabilizeMotion(src, dst, inliers, H) {
  const points = [];
  for (let i = 0; i < src.length; i++) {
    if (!inliers[i]) continue;
    const [x, y] = src[i], [u, v] = dst[i], [a, b] = project(H, x, y);
    points.push({
      x: x * 640, y: y * 360, u: u * 640, v: v * 360,
      projective: Math.hypot((u - a) * 640, (v - b) * 360), weight: 1,
    });
  }
  let a, b, dx, dy;
  for (let pass = 0; pass < 3; pass++) {
    let mass = 0, x = 0, y = 0, u = 0, v = 0;
    for (const p of points) {
      mass += p.weight;
      x += p.weight * p.x;
      y += p.weight * p.y;
      u += p.weight * p.u;
      v += p.weight * p.v;
    }
    if (!(mass > 0)) return H;
    x /= mass; y /= mass; u /= mass; v /= mass;
    let spread = 0, dot = 0, cross = 0;
    for (const p of points) {
      const X = p.x - x, Y = p.y - y, U = p.u - u, V = p.v - v;
      spread += p.weight * (X * X + Y * Y);
      dot += p.weight * (X * U + Y * V);
      cross += p.weight * (X * V - Y * U);
    }
    if (!(spread > 1e-6)) return H;
    a = dot / spread;
    b = cross / spread;
    dx = u - a * x + b * y;
    dy = v - b * x - a * y;
    for (const p of points) {
      p.error = Math.hypot(a * p.x - b * p.y + dx - p.u,
                           b * p.x + a * p.y + dy - p.v);
      p.weight = 1 / (1 + (p.error / 0.75) ** 2);
    }
  }
  const median = key => points.map(p => p[key]).sort((i,j) => i-j)[points.length >> 1];
  if (median("error") > 1.25 * median("projective") + 0.06) return H;
  return [a, -b * 360 / 640, dx / 640, b * 640 / 360, a, dy / 360, 0, 0];
}

// Scoreboards and lower thirds stay nearly pixel-locked during a pan.
// Keep all features for static views and when moving points lack a majority.
function fitMotion(src, dst) {
  const motion = src.map(([x, y], i) =>
    Math.hypot((x - dst[i][0]) * 640, (y - dst[i][1]) * 360));
  if (motion.filter(d => d > 0.18).length > src.length / 2) {
    const keep = (_, i) => motion[i] >= 0.08 || (src[i][1] >= 0.25 && src[i][1] <= 0.75);
    dst = dst.filter(keep);
    src = src.filter(keep);
  }
  return fit(src, dst, 0.009, 12, true);
}
function fit(src, dst, threshold, min = 8, motion = false) {
  if (src.length < min) return null;
  let A = cv.matFromArray(src.length, 1, cv.CV_32FC2, src.flat()),
    B = cv.matFromArray(src.length, 1, cv.CV_32FC2, dst.flat()),
    mask = new cv.Mat(),
    H;
  try {
    H = cv.findHomography(A, B, cv.RANSAC, threshold, mask);
    let count = Array.from(mask.data).reduce((a, b) => a + b, 0);
    if (H.empty() || count < min || count / src.length < 0.44) return null;
    if (min === 12 && !Motion.distributed(src.filter((_,i) => mask.data[i]))) return null;
    const warp = Array.from(H.data64F).slice(0, 8);
    return { H: motion ? stabilizeMotion(src, dst, mask.data, warp) : warp, count };
  } finally {
    A.delete();
    B.delete();
    mask.delete();
    H?.delete();
  }
}
function compose(a, b) {
  a = [...a, 1];
  b = [...b, 1];
  let C = Array.from({ length: 9 }, (_, i) =>
    [0, 1, 2].reduce(
      (s, j) => s + a[3 * Math.floor(i / 3) + j] * b[3 * j + (i % 3)],
      0,
    ),
  );
  return C.slice(0, 8).map((x) => x / C[8]);
}
function align(old, frame, prev) {
  let mats = [],
    mat = () => {
      let m = new cv.Mat();
      mats.push(m);
      return m;
    };
  let pts = mat(),
    dest = mat(),
    status = mat(),
    err = mat(),
    mask = new cv.Mat(360, 640, cv.CV_8UC1, new cv.Scalar(255));
  mats.push(mask);
  try {
    for (let b of prev)
      if (!b.ball)
        cv.rectangle(
          mask,
          new cv.Point(
            Math.floor((b.x - b.w * 0.54) * 640),
            Math.floor((b.y - b.h) * 360),
          ),
          new cv.Point(
            Math.ceil((b.x + b.w * 0.54) * 640),
            Math.ceil(b.y * 360),
          ),
          new cv.Scalar(0),
          -1,
        );
    cv.rectangle(
      mask,
      new cv.Point(0, 0),
      new cv.Point(105, 94),
      new cv.Scalar(0),
      -1,
    );
    cv.rectangle(
      mask,
      new cv.Point(500, 313),
      new cv.Point(639, 359),
      new cv.Scalar(0),
      -1,
    );
    cv.goodFeaturesToTrack(old, pts, 260, 0.008, 8, mask);
    if (pts.rows < 12) return null;
    cv.calcOpticalFlowPyrLK(
      old,
      frame,
      pts,
      dest,
      status,
      err,
      new cv.Size(25, 25),
      3,
    );
    const back = mat(), good = mat(), residual = mat();
    cv.calcOpticalFlowPyrLK(frame, old, dest, back, good, residual, new cv.Size(25,25), 3);
    let src = [],
      dst = [];
    for (let i = 0; i < pts.rows; i++)
      if (status.data[i] && good.data[i] && err.data32F[i] < 22) {
        if (Math.hypot(back.data32F[i*2]-pts.data32F[i*2],
                       back.data32F[i*2+1]-pts.data32F[i*2+1]) > 1.75) continue;
        let [x, y] = dest.data32F.subarray(i * 2, i * 2 + 2);
        if (x < 1 || y < 1 || x >= 639 || y >= 359) continue;
        src.push([x / 640, y / 360]);
        dst.push([pts.data32F[i * 2] / 640, pts.data32F[i * 2 + 1] / 360]);
      }
    let m = fitMotion(src, dst);
    if (!m) return null;
    let corners = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ].map((p) => project(m.H, ...p));
    if (
      corners.some(
        ([x, y]) =>
          !Number.isFinite(x + y) ||
          x < -0.55 ||
          x > 1.55 ||
          y < -0.55 ||
          y > 1.55,
      )
    )
      return null;
    for (let i = 0; i < 4; i++) {
      let [x, y] = corners[i],
        a = corners[(i + 1) % 4],
        b = corners[(i + 3) % 4],
        det = (a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x);
      if (det > -0.51 || det < -1.8) return null;
    }
    return m;
  } finally {
    mats.forEach((m) => m.delete());
  }
}
function fromCourt(points) {
  if (!points) return null;
  let map = [
    [0, 0],
    [0, 3],
    [0, 17],
    [0, 33],
    [0, 47],
    [0, 50],
    [47, 50],
    [47, 0],
    [19, 17],
    [19, 33],
    [94, 50],
    [94, 47],
    [94, 33],
    [94, 17],
    [94, 3],
    [94, 0],
    [75, 17],
    [75, 33],
  ];
  let s = [],
    d = [];
  points.forEach(([x, y, c], i) => {
    if (c > 0.55 && map[i] && x > 1 && y > 1 && x < 959 && y < 539) {
      s.push([x / 960, y / 540]);
      d.push(map[i]);
    }
  });
  let res = fit(s, d, 1.8, 6);
  if (!res) return null;
  let a = project(res.H, 0.5, 0.7),
    b = project(res.H, 0.6, 0.7),
    c = project(res.H, 0.5, 0.8);
  return b[0] > a[0] && c[1] > a[1] && Math.hypot(b[0] - a[0], b[1] - a[1]) < 20
    ? res.H
    : null;
}
// Reconcile registration drift between trusted anchors. Never bridge failed alignments.
function refineCamera(camera, tracks) {
  let right = -1,
    reverse = null;
  for (let i = camera.length - 1; i >= 0; i--) {
    const row = camera[i],
      next = camera[i + 1];
    if (row.source === "manual" || row.source === "landmarks") {
      right = i;
      reverse = row.H;
      continue;
    }
    if (!reverse || !next?.step) {
      right = -1;
      reverse = null;
      continue;
    }
    let [a, b, c, d, e, f, g, h] = next.step;
    let det = a * e - b * d;
    if (Math.abs(det) < 1e-6) {
      reverse = null;
      continue;
    }
    const inverse = [
      e - f * h,
      c * h - b,
      b * f - c * e,
      f * g - d,
      a - c * g,
      c * d - a * f,
      d * h - e * g,
      b * g - a * h,
    ].map((x) => x / det);
    reverse = compose(reverse, inverse);
    if (
      !row.H ||
      !reverse.every(Number.isFinite) ||
      camera[right].t - row.t > 3
    )
      continue;
    const err = [
      [0.35, 0.52],
      [0.5, 0.64],
      [0.65, 0.73],
    ].map(([x, y]) => {
      const [u, v] = project(row.H, x, y),
        [r, s] = project(reverse, x, y);
      return Math.hypot(u - r, v - s);
    });
    if (Math.max(...err) > 9) continue;
    let left = i - 1;
    while (left >= 0 && camera[left].source === "motion") left--;
    if (left < 0 || !camera[left].H) continue;
    let weight = (i - left) / (right - left);
    row.H = row.H.map((v, j) => v * (1 - weight) + reverse[j] * weight);
    row.source = "blended";
  }
  const lookup = new Map(camera.map((q) => [q.t, q]));
  for (const player of tracks) {
    const marks = new Map(player.f.map((q) => [q[0], q]));
    for (const point of player.k) {
      const row = lookup.get(point[0]),
        screen = marks.get(point[0]);
      if (row?.source !== "blended" || !screen) continue;
      const [x, y] = project(row.H, screen[1] / 100, screen[2] / 100);
      if (x >= 0 && y >= 0 && x <= 94 && y <= 50) {
        point[1] = x;
        point[2] = y;
      }
    }
  }
  for (let row of camera) delete row.step;
}
function drawGrid(c, t) {
  let a = Motion.cameraAt(data.camera, t);
  if (!a?.H) return;
  let [A, B, C, D, E, F, G, H] = a.H,
    inv = [
      E - F * H,
      C * H - B,
      B * F - C * E,
      F * G - D,
      A - C * G,
      C * D - A * F,
      D * H - E * G,
      B * G - A * H,
    ].map((x) => x / (A * E - B * D));
  c.save();
  c.globalAlpha = 0.85;
  court(c, (x, y) => {
    let [u, v] = project(inv, x, y);
    return [960 * u, 540 * v];
  });
  c.restore();
}
// Global minimum-cost one-to-one assignment, including an unmatched column for each slot.
function match(cost) {
  let n = cost.length,
    m = cost[0].length,
    U = Array(n + 1).fill(0),
    V = Array(m + 1).fill(0),
    p = Array(m + 1).fill(0),
    w = p.slice();
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j = 0,
      min = Array(m + 1).fill(Infinity),
      used = Array(m + 1).fill(false);
    do {
      used[j] = true;
      let a = p[j],
        d = Infinity,
        k = 0;
      for (let h = 1; h <= m; h++)
        if (!used[h]) {
          let val = cost[a - 1][h - 1] - U[a] - V[h];
          if (val < min[h]) {
            min[h] = val;
            w[h] = j;
          }
          if (min[h] < d) {
            d = min[h];
            k = h;
          }
        }
      for (let h = 0; h <= m; h++)
        if (used[h]) {
          U[p[h]] += d;
          V[h] -= d;
        } else min[h] -= d;
      j = k;
    } while (p[j]);
    do {
      let k = w[j];
      p[j] = p[k];
      j = k;
    } while (j);
  }
  return cost.map((_, i) => p.indexOf(i + 1, 1) - 1);
}
function shirt(b, px) {
  let hist = Array(24).fill(0),
    shades = Array(27).fill(0),
    l = 0;
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 9; i++) {
      let x = clamp(Math.round((b.x + (i - 4) * b.w * 0.05) * 640), 0, 639),
        y = clamp(Math.round((b.y - b.h * (0.8 - j * 0.043)) * 360), 0, 359),
        o = 4 * (y * 640 + x);
      let val = (px[o] + px[o + 1] * 2 + px[o + 2]) / 4;
      // Opponent colours retain jersey hue even when luminance matches.
      const bucket = d => d < -18 ? 0 : d > 18 ? 2 : 1;
      shades[9*Math.floor(j/4)+3*bucket(px[o]-px[o+1])+bucket(px[o+2]-px[o+1])] += 1/108;
      l += val;
      hist[Math.floor(val / 32) + 8 * Math.floor(j / 4)] += 1 / 108;
    }
  b.hist = hist;
  b.shades = shades;
  b.lum = l / 108;
}
function record(p, b, t) {
  p.f.push([t, 100 * b.x, 100 * b.y, +b.score.toFixed(3)]);
  if (b.pose) p.joints.push([t, b.pose]);
  if (b.xy) p.k.push([t, ...b.xy]);
}
function associate(tracks, boxes, t, M) {
  let people = boxes
    // Distant players can shrink below the usual height cutoff. Only
    // strong detections can enter that band, including on reappearance.
    .filter((b) => !b.ball && b.h > (b.score >= .65 ? .07 : .095))
    .sort((a, b) => b.score - a.score)
    .slice(0, 18);
  for (let p of tracks)
    if (p.prev && M) {
      let [a, b, c, d, e, f, g, h] = M,
        inv = [
          e - f * h,
          c * h - b,
          b * f - c * e,
          f * g - d,
          a - c * g,
          c * d - a * f,
          d * h - e * g,
          b * g - a * h,
        ].map((x) => x / (a * e - b * d));
      let pos = project(inv, p.prev.x, p.prev.y);
      if (p.prev.pose) p.prev.pose = p.prev.pose.map(([x,y,c]) => {
        const [u,v] = project(inv,x/960,y/540);
        return [960*u,540*v,c];
      });
      if (pos.every(Number.isFinite)) [p.prev.x, p.prev.y] = pos;
    }
  const crowded = new Set(people.filter(b => people.some(q =>
    q !== b && Math.abs(q.x-b.x) < .38*(q.w+b.w) &&
    Math.abs(q.y-b.y) < .35*Math.max(q.h,b.h))));
  const difference = (u,v) => u && v ?
    u.reduce((sum,x,i) => sum+Math.abs(x-v[i]),0)/2 : 0;
  let cost = tracks.map((p) =>
    people
      .map((b) => {
        let a = p.prev,
          light = b.lum > 82,
          teamPenalty = light !== (p.team === 0) ? 0.17 : 0;
        if (!a && b.score < .24) return 3;
        // At capacity a distant spectator can consume a full roster slot.
        // For image detections, prefer a larger foreground subject to a
        // guessed shirt team when allocating an empty slot.
        if (!a && people.length > tracks.length && b.shades)
          return .48 + teamPenalty * .2 - .21*b.score - .55*Math.min(b.h,.4) - .12*b.y;
        if (!a) return 0.48 + teamPenalty * 1.6 - 0.21 * b.score - 0.26 * b.h;
        let dt = t - a.t,
          look = difference(b.hist,p.hist),
          hue = difference(b.shades,p.shades);
        let dist = Math.hypot(
          a.x + a.vx * Math.min(0.45, dt) - b.x,
          (a.y + a.vy * Math.min(0.45, dt) - b.y) * 0.62,
        );
        // A weak detection may continue a recent, close match only.
        if (b.score < .24 && (dt > .32 || dist > .046 || look > .55 || hue > .4)) return 3;
        if (dt < 0.7 && dist > 0.115 + dt * 0.38) return 3;
        if (dt > 1.1) {
          // Compare the return against several clean views, not the last
          // partially hidden shirt. Avoid impossible court displacements.
          const samples=p.gallery || [];
          const appearance=Math.min(.38*look+.17*hue,
            ...samples.map(q=>.38*difference(q.hist,b.hist)+.17*difference(q.shades,b.shades)));
          if (appearance>.39 || b.score<.35 ||
              (a.xy && b.xy && Math.hypot(a.xy[0]-b.xy[0],a.xy[1]-b.xy[1])>35*dt+3))return 3;
          return (
            0.24 +
            appearance + .06*Math.min(2,Math.abs(Math.log(a.h/b.h))) +
            teamPenalty * 0.8 +
            Math.min(0.17, dist * 0.32) -
            0.14 * b.score
          );
        }
        let delta =
          a.xy && b.xy ? Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) : 0;
        return (
          // Preserve a short, well-localized continuation when a shirt sample
          // exists. Limit the bonus so contradictory appearance can still win.
          (p.hist && dt <= .32 && dist < .055 ? -.10 : 0) +
          Math.min(0.49, dist / (0.21 + dt * 0.32)) +
          .37 * look + .16 * hue + (b.score < .24 ? .16 : 0) +
          (dt <= .42 ? Motion.mismatch(a,b) : 0) +
          0.09 * Math.abs(Math.log(a.h / b.h)) +
          teamPenalty * 0.48 +
          0.055 * Math.min(dt, 2) -
          0.13 * b.score +
          Math.min(0.16, delta / 70)
        );
      })
      .concat(tracks.map(() => (p.prev?.t != null ? 0.68 : 0.59))),
  );
  // A stale track's extrapolated position may land exactly on another
  // athlete. Prefer a convincing live continuation at that detection,
  // without penalizing returns elsewhere or reserving a box outright.
  const ages = tracks.map(p => p.prev ? t - p.prev.t : Infinity);
  for (let j = 0; j < people.length; j++) {
    let freshest = Infinity;
    for (let i = 0; i < tracks.length; i++)
      if (cost[i][j] < .25) freshest = Math.min(freshest, ages[i]);
    if (freshest >= .32) continue;
    for (let i = 0; i < tracks.length; i++)
      if (Number.isFinite(ages[i]) && ages[i] > freshest + .08)
        cost[i][j] += .2;
  }
  match(cost).forEach((j, i) => {
    let b = people[j],
      p = tracks[i],
      a = p.prev;
    if (!b) return;
    let dt = a ? t - a.t : 10,
      vel = (key) =>
        dt < 0.7 ? (0.55 * (b[key] - a[key])) / dt + 0.45 * a["v" + key] : 0;
    p.prev = { ...b, t, vx: vel("x"), vy: vel("y") };
    if(!crowded.has(b) && b.score>=.55){
      const gallery=p.gallery??=[];
      if(!gallery.length || t-gallery.at(-1).t>=.5)gallery.push({t,hist:b.hist,shades:b.shades});
      if(gallery.length>12)gallery.shift();
    }
    // Keep clean appearance evidence through overlapping boxes.
    if (!p.hist || (!crowded.has(b) && b.score >= .35)) {
      const blend = (prev, fresh) => fresh?.map((v,i) => prev ? .86*prev[i]+.14*v : v);
      p.hist = blend(p.hist,b.hist);
      p.shades = blend(p.shades,b.shades);
    }
    record(p, b, t);
  });
}
// Multi-scale radial response for warm orange and yellow balls. Preserve local
// peaks within each cell rather than one global winner per scale.
const ballRings = [3, 4, 5, 6, 7, 8, 10, 12, 15].map((R) => {
  const ring = (r, n) =>
    Int32Array.from(
      { length: n },
      (_, i) =>
        Math.round(r * Math.cos((i * 2 * Math.PI) / n)) +
        640 * Math.round(r * Math.sin((i * 2 * Math.PI) / n)),
    );
  return {
    R,
    core: ring(0.42 * R, 8),
    edge: ring(0.74 * R, 12),
    outer: ring(1.36 * R, 16),
  };
});
const support = new Int32Array(640 * 360);
const chroma = new Float32Array(640 * 360);
const leather = new Float32Array(640 * 360);
function ballShapes(px) {
  let out = [],
    count = 0;
  for (let n = 0; n < chroma.length; n++) {
    const r = px[4 * n],
      g = px[4 * n + 1],
      b = px[4 * n + 2];
    const orange = Math.min(
      (r - g - 18) / 22,
      (r - b - 20) / 22,
      (g - b + 15) / 18,
      Math.min((250 - r) / 20, Math.max((224 - r) / 39, (r - g - 63) / 30)),
    );
    const yellow = Math.min(
      (Math.min(r, g) - b - 9) / 22,
      (40 - Math.abs(r - g)) / 17,
      (r - 114) / 45,
    );
    // A dark warm ball against a light wood court can have the same
    // chromaticity as its background. Keep a second, luminance-aware mask.
    leather[n] = Math.max(0, Math.min(1, (r-52)/30, (184-r)/40,
      (r-g-12)/18, (g-b-3)/12, (g-.29*r)/18));
    chroma[n] = Math.min(1, Math.max(0, orange, yellow));
    if (Math.max(chroma[n],leather[n]) >= 0.25) support[count++] = n;
  }
  for (const { R, core, edge, outer } of ballRings) {
    const pad = Math.ceil(R * 1.4);
    const best = new Map(),
      cell = 2 * R;
    for (let n = 0; n < count; n++) {
      const i = support[n],
        x = i % 640,
        y = (i / 640) | 0;
      if (x < pad || y < pad || x >= 640 - pad || y >= 360 - pad) continue;
      let disc = 0;
      if (leather[i] > .35) {
        let coreMass=0;
        for (const d of core) coreMass+=leather[i+d];
        if (coreMass>4) {
          let ringMass=0, open=0, bright=0;
          for(const d of edge) ringMass+=leather[i+d];
          for(const d of outer) {
            open += 1-leather[i+d];
            if(px[4*(i+d)+1] > px[4*i+1]+65) bright++;
          }
          if (bright>=5 && open>=11 && ringMass>5)
            disc = (coreMass+ringMass)/20 * open/16;
        }
      }
      let p = 0,
        q = 0,
        z = 0;
      for (let j = 0; j < core.length; j++) p += chroma[i + core[j]];
      if (!disc && p < 2.5) continue;
      for (let j = 0; j < edge.length; j++) q += chroma[i + edge[j]];
      if (!disc && q < 1.5) continue;
      for (let j = 0; j < outer.length; j++) z += chroma[i + outer[j]];
      const score = Math.max(disc, (p + q) / 20 - (1.16 * z) / 16);
      if (score < 0.18) continue;
      const k = Math.floor(x / cell) + 640 * Math.floor(y / cell);
      if (!best.has(k) || best.get(k).score < score)
        best.set(k, { x, y, R, score, disc });
    }
    for (const b of [...best.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 35))
      out.push({
        ...b,
        x: b.x / 640,
        y: b.y / 360,
        h: (2 * R) / 360,
        w: (2 * R) / 640,
        shape: true,
        ball: true,
      });
  }
  return out;
}
// Keep two observations in the current camera frame, including across missed samples.
function predictBall(history, t, M) {
  if (M) {
    const [a, b, c, d, e, f, g, h] = M;
    const inv = [
      e - f * h,
      c * h - b,
      b * f - c * e,
      f * g - d,
      a - c * g,
      c * d - a * f,
      d * h - e * g,
      b * g - a * h,
    ].map((x) => x / (a * e - b * d));
    for (const q of history) {
      const pos = project(inv, q.x, q.y);
      if (!pos.every(Number.isFinite)) {
        history.length = 0;
        return null;
      }
      [q.x, q.y] = pos;
    }
  }
  const last = history.at(-1),
    prior = history.at(-2);
  if (!last || t - last.t > 0.52) return null;
  const gap = prior ? last.t - prior.t : 0;
  const gain =
    gap > 0 && gap < 0.45 ? Math.min(1, (t - last.t) / gap) * 0.65 : 0;
  return ["x", "y"].map((k) => last[k] + gain * (last[k] - (prior || last)[k]));
}
// Retain a single previous image for motion contrast. The sequence stores
// only shortlisted numeric observations and path scores, never video frames.
const ballStates = new WeakMap();
const ballPixels = new WeakMap();
function ballDistance(a, b) {
  return Math.hypot((a.x - b.x) * 640, (a.y - b.y) * 360);
}
function chooseBall(p, boxes, t, px, M) {
  const prevPixels = ballPixels.get(p);
  ballPixels.set(p, px);
  let moving = 0;
  if (prevPixels)
    for (let n = 0; n < px.length; n += 68)
      if (Math.abs(prevPixels[n] - px[n]) > 12) moving++;
  const people = boxes.filter((b) => !b.ball && b.h > 0.09);
  const neural = boxes.filter(
    (b) =>
      b.ball &&
      b.h > 0.009 &&
      b.h < 0.14 &&
      b.w / b.h > 0.28 &&
      b.w / b.h < 1.05,
  );
  const candidates = ballShapes(px);
  const expected = people.map((b) => b.h * 360 * 0.061).sort((a, b) => a - b)[
    Math.floor(0.65 * people.length)
  ];
  for (const q of neural)
    candidates.push({
      x: q.x,
      y: q.y,
      score: q.score,
      R: Math.sqrt(q.w * q.h * 640 * 360) / 2,
      xy: q.xy,
    });
  for (const b of candidates) {
    let best = 0,
      head = 0;
    for (const q of people) {
      const d = Math.hypot((b.x - q.x) * 640, (b.y - q.y + q.h * 0.46) * 360);
      const ratio = b.R / (q.h * 360);
      const scale = Math.min(ratio / 0.06, 0.08 / ratio, 1);
      best = Math.max(
        best,
        scale *
          Math.min(1, (0.68 * q.h * 360) / d) *
          Math.min(1, (q.h * 360) / 55),
      );
      const nose = q.pose?.[0];
      if (
        nose?.[2] > 0.5
          ? Math.hypot(nose[0] / 1.5 - b.x * 640, nose[1] / 1.5 - b.y * 360) <
            q.h * 360 * 0.105
          : Math.abs(b.x - q.x) < q.w * 0.27 &&
            Math.abs(b.y - q.y + q.h * 0.89) < q.h * 0.12
      )
        head = 1;
    }
    const hand = Motion.nearHand(b, people);
    const match = neural.find((q) => ballDistance(b, q) < b.R * 1.5);
    const cx = Math.min(639, Math.round(640 * b.x)),
      cy = Math.min(359, Math.round(360 * b.y));
    const idx = 4 * (cy * 640 + cx);
    const red = px[idx],
      green = px[idx + 1],
      blue = px[idx + 2];
    b.warm = red - green;
    const material = Math.min(
      1.5,
      Math.max(0, (red * 0.73 - green) / 22),
      Math.max(0, (green - blue + 9) / 24),
    );
    const lime = Math.max(
      0,
      Math.min(
        1,
        (35 - Math.abs(red - green)) / 18,
        (Math.min(red, green) - blue - 13) / 22,
      ),
    );
    let change = 0;
    if (prevPixels && moving > 45) {
      const step = Math.round(0.65 * b.R);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (
            cx + dx * step < 0 ||
            cx + dx * step >= 640 ||
            cy + dy * step < 0 ||
            cy + dy * step >= 360
          )
            continue;
          const j = idx + 4 * step * (dy * 640 + dx);
          change +=
            Math.min(
              1,
              (Math.abs(px[j] - prevPixels[j]) +
                Math.abs(px[j + 1] - prevPixels[j + 1]) +
                Math.abs(px[j + 2] - prevPixels[j + 2])) /
                120,
            ) / 9;
        }
    } else change = 0.45;
    // Match perspective to the observed roster, reducing small graphics and broad floor patches.
    const oversize = b.R > 8 && best < 0.35 ? 0.48 : 0;
    const sizeBonus = Math.min(0.2, Math.max(0, (b.R - 4) * 0.07));
    const strong = match?.score || 0;

    // Extra evidence for saturated orange where the two other masks do not fire.
    const colorEvidence = b.shape && !b.disc && !lime ?
      Math.min(0.35, Math.max(0, (b.warm - 85) / 120)) : 0;
    b.rank = colorEvidence + (b.disc ? Math.max(0,b.disc-.68)*2 : 0) +
      (b.shape ? b.score + strong : 1.5 * b.score + 0.3) +
      best * 0.39 +
      Number(hand) * 0.08 -
      head * 0.44 +
      material * 0.42 +
      sizeBonus +
      lime * 0.39 -
      oversize -
      (expected && b.R < expected * 0.8 ? 0.41 : 0) -
      (best < 0.15 ? 0.43 : 0) +
      Math.min(0.3, (change - 0.35) * 1.45);
  }
  candidates.sort((a, b) => b.rank - a.rank);
  const shortlist = [];
  for (const b of candidates) {
    if (b.rank < 0.67 || shortlist.length >= 12) break;
    if (shortlist.some((q) => ballDistance(q, b) < Math.max(b.R, q.R)))
      continue;
    if (b.shape && p.transform) {
      const q = project(p.transform, b.x, b.y);
      if (q[0] >= 0 && q[0] <= 94 && q[1] >= 0 && q[1] <= 50) b.xy = q;
    }
    shortlist.push(b);
  }
  // Dynamic programming over real candidates plus a null state. Each branch
  // predicts from its last two observations in the current camera coordinates.
  // Discard alternatives ending at the same candidate. No coordinates are
  // generated for a gap, even when its trajectory is predictable.
  const prev = ballStates.get(p) ?? [{ value: 0 }];
  for (const node of prev) {
    const history = node.history?.map((q) => ({ ...q })) || [];
    node.next = predictBall(history, t, M);
    node.current = history;
  }
  // Use the middle of a full shortlist as a clutter estimate. Raise the
  // cost of choosing an ambiguous observation over a gap in crowded frames.
  const cost = Math.max(1.42, Math.min(1.9, (shortlist[5]?.rank || 0) + 0.26));
  const next = [];
  for (const b of [...shortlist, null]) {
    let value = -Infinity,
      parent;
    for (const a of prev) {
      let v = a.value;
      if (b) {
        v += b.rank - cost;
        if (a.next) {
          const delta = ballDistance(b, { x: a.next[0], y: a.next[1] });
          // A null state advances the clock but supplies no new observation.
          const sigma = 12 + 125 * (t - a.current.at(-1).t);
          const size = Math.abs(Math.log(a.radius / b.R));
          // Penalize jumps between similarly sized objects of different
          // colors, allowing small shifts from shading and compression.
          v +=
            0.3 -
            1.2 * Math.min(1, delta / (sigma * 5)) -
            0.25 * Math.min(1, Math.max(0, Math.abs(a.warm - b.warm) - 15) / 50) -
            0.32 * Math.min(1, size * 1.6);
        } else v -= 0.14;
      }
      if (v > value) {
        value = v;
        parent = a;
      }
    }
    const history = b
      ? [parent.current.at(-1), { t, x: b.x, y: b.y }].filter(Boolean)
      : parent.current;
    next.push({ b, t, parent, value, history, warm: b?.warm ?? parent.warm, radius: b?.R || parent.radius });
  }
  ballStates.set(p, next);
}
function finishBall(p) {
  const paths = ballStates.get(p);
  if (!paths) return;
  const result = [];
  for (
    let node = paths.sort((a, b) => b.value - a.value)[0];
    node;
    node = node.parent
  )
    if (node.b) result.push(node);
  for (const { b, t } of result.reverse()) {
    record(p, b, t);
    p.sources.push([t, b.shape ? "color + context" : "detector"]);
  }
  ballStates.delete(p);
  ballPixels.delete(p);
}
function swapIDs() {
  v.pause();
  let a = sel(),
    n = prompt("Swap future samples with which jersey on this team?"),
    b = ps().find((p) => p.team === a.team && p.n === n);
  if (!b || b === a) return say("Choose a different player on the same team.");
  snap();
  for (let k of ["f", "k", "joints", "stereo", "alternate"]) {
    let x = a[k] || [],
      y = b[k] || [];
    a[k] = x
      .filter((q) => q[0] < time())
      .concat(y.filter((q) => q[0] >= time()));
    b[k] = y
      .filter((q) => q[0] < time())
      .concat(x.filter((q) => q[0] >= time()));
  }
  last = "";
  delete a.views; delete b.views;
  say("Identities swapped from " + fmt(time()));
}
const buf = document.createElement("canvas");
buf.width = buf.height = 640;
// Keep corroborated pre-NMS peaks separate from normal detections. Nearby
// network outputs are correlated. Their count is a support gate, not certainty.
function partialPool(boxes, top, bottom, H) {
  const pool = [];
  for (const b of boxes.filter(b => !b.ball && b.h > .1 && b.score >= .04 &&
      b.y >= top && b.y <= bottom).sort((a,b) => b.score-a.score)) {
    const peak = pool.find(q => Math.abs(q.x-b.x) < .1*(q.w+b.w) &&
      Math.abs(q.y-b.y) < .05*(q.h+b.h));
    if (peak) peak.votes++;
    else if (pool.length < 48) {
      if (H && b.h < .155) {
        const [x,y] = project(H,b.x,b.y);
        if (!(x >= -1 && x <= 95 && y >= -1 && y <= 51)) continue;
      }
      const {x,y,h,w,score} = b;
      pool.push({x,y,h,w,score,votes:1});
    }
  }
  return pool.filter(q => q.votes >= 2);
}

// Search near a short track gap. Only a measured box can supply a film
// position. Never train appearance, infer joints or fit cameras from it.
function recoverPartial(tracks, frames) {
  const dist = (a,b) => Math.hypot((a.x-b.x)*640,(a.y-b.y)*360);
  const index = new Map(frames.map(({t},i) => [t,i]));
  const used = frames.map(() => []);
  const rows = tracks.map(p => p.f.map(([t,x,y]) => {
    const point = {t,x:x/100,y:y/100};
    used[index.get(t)].push(point);
    return point;
  }));
  // Reconsider a weak, abrupt jump against nearby detector evidence.
  // Never move a mapped sample. Discard the displaced box's pose.
  for (const [i,p] of tracks.entries()) {
    for (let j=1; j<rows[i].length; j++) {
      const a=rows[i][j-1], b=rows[i][j], k=index.get(b.t);
      const row=p.f[j];
      if (b.t-a.t>.32 || row[3]>.4 || dist(a,b)<15 || p.k.some(r=>r[0]===b.t)) continue;
      const better = frames[k].cand.filter(q =>
        q.votes >= 2 && q.score >= .1 && dist(q,a)<.6*dist(a,b) &&
        dist(q,a)<17 && dist(q,b)<32 && used[k].every(r=>r===b || dist(q,r)>12))
        .sort((u,v)=>dist(u,a)-dist(v,a))[0];
      if (!better) continue;
      b.x=better.x;
      b.y=better.y;
      p.f[j]=[b.t,b.x*100,b.y*100,+better.score.toFixed(3),"partial"];
      p.joints=p.joints.filter(r=>r[0]!==b.t);
    }
  }
  let added = 0;
  tracks.forEach((p,i) => {
    const hist = rows[i];
    for (let j=0; j<hist.length; j++) {
      const start = hist[j], end = hist[j+1], prior = hist[j-1];
      const gap = end ? end.t-start.t : Infinity;
      const bounded = gap <= .81;
      // Beyond an endpoint, require two recent anchors and a nearby player.
      if (!bounded && (!prior || start.t-prior.t > .32)) continue;
      let last = start;
      const proposed = [];
      for (let k=index.get(start.t)+1; k<frames.length; k++) {
        const {t,cand} = frames[k], dt = t-start.t;
        if (dt >= gap || dt > (bounded ? .8 : .41)) break;
        const u = dt/gap;
        const center = bounded ? {
          x:start.x*(1-u)+end.x*u, y:start.y*(1-u)+end.y*u
        } : last;
        const b = cand.filter(q => dist(q,center) < (bounded ? 30 : 17) && (q.score >= .07 || (bounded && gap >= .59)) &&
          used[k].every(r => dist(q,r) > (bounded ? 8 : 12)))
          .sort((a,b) => dist(a,center)-dist(b,center))[0];
        if (!b || (!bounded && !used[k].some(r => dist(r,b) < .4*b.h*360))) continue;
        proposed.push({t,b,k});
        last = b;
      }
      // Require adjacent image support for less reliable clusters.
      for (const {t,b,k} of proposed) {
        if ((b.score < .07 || b.votes < 3) && !proposed.some(q =>
          Math.abs(q.k-k)===1 && dist(q.b,b)<34 && Math.abs(q.b.h-b.h)<.1)) continue;
        p.f.push([t,b.x*100,b.y*100,+b.score.toFixed(3),"partial"]);
        used[k].push(b);
        added++;
      }
    }
    p.f.sort((a,b) => a[0]-b[0]);
  });
  return added;
}
function suppress(B) {
  let boxes = [];
  for (let b of B.sort((a, b) => b.score - a.score)) {
    let dup = boxes.find(
      (p) =>
        p.ball === b.ball &&
        Math.abs(p.x - b.x) < 0.31 * (p.w + b.w) &&
        Math.abs(p.y - b.y) < 0.19 * (p.h + b.h),
    );
    if (dup) {
      if (!dup.pose && b.pose) dup.pose = b.pose;
      continue;
    }
    boxes.push(b);
  }
  return boxes;
}
// MP4 presentation timestamps are discrete. A floating point seek at a frame
// boundary can round to the previous frame. Leave reported sample times intact.
function decodeTime(t, duration) {
  return Math.min(t + .0001, Math.max(t, duration - .000001));
}
async function scan(extraction = null) {
  if (running) {
    stop = true;
    return;
  }
  if (!extraction && typeof detectorPool === "undefined")
    return say("Review build. Import engine JSON or mark positions manually.");
  if (data.real) return say("Open real footage first.");
  if (!v.videoWidth) return say("Wait for the film to load.");
  const top = $("topBound").valueAsNumber / 100, bottom = $("bottomBound").valueAsNumber / 100;
  if (!(top >= 0 && top < bottom && bottom <= 1)) return say("Choose increasing foot bounds between 0 and 100%.");
  v.pause();
  running = true;
  stop = false;
  $("scan").disabled = false;
  $("scan").textContent = "Stop scan";
  let old = data,
    gray = null,
    a = document.createElement("video");
  try {
    let pose = $("pose").checked,
      pan = $("pan").checked;
    if (!cv.Mat) throw Error("Motion engine is loading. Retry in a moment.");
    if (!extraction) {
      say("Loading local detector…");
      await detectorPool.load(pose);
    }
    a.muted = true;
    a.src = v.currentSrc;
    await new Promise((ok, no) => {
      a.onloadeddata = ok;
      a.onerror = no;
    });
    let begin = extraction ? 0 : time(),
      end = extraction
        ? dur()
        : Math.min(dur(), begin + (+$("span").value || dur())),
      n = 0,
      tracks = Array.from({ length: 11 }, (_, i) => ({
        n: i === 10 ? "Ball" : String((i % 5) + 1),
        team: Math.floor(i / 5),
        f: [],
        k: [],
        joints: [],
        auto: true,
      }));
    let H = data.anchors?.length && pan ? null : data.H,
      prev = [],
      camera = [],
      anchors = (data.anchors || [])
        .filter((a) => a.t >= begin - 0.12)
        .sort((a, b) => a.t - b.t),
      previousT = begin - 0.12;
    const partialFrames = [];
    const rate = extraction?.hz > 0 ? extraction.hz : +$("scanRate").value;
    for (let i = 0; !stop && old === data; i++) {
      let f = extraction?.frames[i],
        t = f ? f.t : begin + i / rate;
      if (t >= end || (extraction && !f)) break;
      await new Promise((ok, no) => {
        a.onseeked = ok;
        a.onerror = no;
        a.currentTime = decodeTime(t, a.duration);
      });
      let c = buf.getContext("2d", { willReadFrequently: true }),
        s = 640 / Math.max(a.videoWidth, (a.videoHeight * 16) / 9),
        w = a.videoWidth * s,
        h = a.videoHeight * s;
      c.fillStyle = "#727272";
      c.fillRect(0, 0, 640, 640);
      c.drawImage(a, (640 - w) / 2, (640 - h) / 2, w, h);
      let img = c.getImageData(0, 140, 640, 360),
        px = img.data,
        rgba = cv.matFromImageData(img),
        next = new cv.Mat();
      cv.cvtColor(rgba, next, cv.COLOR_RGBA2GRAY);
      rgba.delete();
      let m = gray && pan ? align(gray, next, prev) : null;
      if (!m && gray && pan && H) {
        let from = camera.at(-1).t,
          inter = gray,
          chain = [1, 0, 0, 0, 1, 0, 0, 0],
          support = 999;
        try {
          for (let j = 1; j <= 6; j++) {
            let g = next;
            if (j < 6) {
              await new Promise((ok, no) => {
                a.onseeked = ok;
                a.onerror = no;
                a.currentTime = decodeTime(from + ((t - from) * j) / 6, a.duration);
              });
              c.drawImage(a, (640 - w) / 2, (640 - h) / 2, w, h);
              let rgba = cv.matFromImageData(c.getImageData(0, 140, 640, 360));
              g = new cv.Mat();
              cv.cvtColor(rgba, g, cv.COLOR_RGBA2GRAY);
              rgba.delete();
            }
            let d = align(inter, g, prev);
            if (inter !== gray) inter.delete();
            inter = g;
            if (!d) {
              chain = null;
              break;
            }
            chain = compose(chain, d.H);
            support = Math.min(support, d.count);
          }
          if (chain) m = { H: chain, count: support };
        } finally {
          if (inter !== gray && inter !== next) inter.delete();
          c.putImageData(img, 0, 140);
        }
      }
      gray?.delete();
      gray = next;
      if (i && pan) H = m && H ? compose(H, m.H) : null;
      let anchor = anchors
        .filter((a) => a.t > previousT + 0.00001 && a.t <= t + 0.5 / rate)
        .at(-1);
      let source = H ? (pan ? "motion" : "fixed") : "lost";
      if (pan && anchor) {
        H = anchor.H;
        source = "manual";
      } else if (!H && f?.court && !anchors.length) {
        H = fromCourt(f.court);
        if (H) source = "landmarks";
      }
      previousT = t + 0.5 / rate;
      camera.push({
        t,
        H: H || null,
        source,
        step: m?.H,
        inliers: m?.count || 0,
      });
      let B;
      if (f) B = f.boxes;
      else {
        B = await detectorPool.detect(px, pose);
        partialFrames.push({t, cand: partialPool(B, top, bottom, H)});
        B = B.filter(b => !b.secondary);
      }
      let boxes = suppress(B).filter((b) => {
        if (!b.ball && (b.y < top || b.y > bottom)) return false;
        if (!b.ball) shirt(b, px);
        if (H) {
          let pos = project(H, b.x, b.y);
          if (pos[0] >= -1 && pos[0] <= 95 && pos[1] >= -1 && pos[1] <= 51)
            b.xy = pos.map((x, j) => clamp(x, 0, j ? 50 : 94));
          else if (!b.ball && b.h < 0.155) return false;
        }
        return true;
      });
      associate(tracks.slice(0, 10), boxes, t, m?.H);
      tracks[10].transform = H;
      tracks[10].sources ??= [];
      chooseBall(tracks[10], boxes, t, px, m?.H);
      prev = boxes;
      n++;
      say(
        "Scanning " +
          fmt(t) +
          " / " +
          fmt(end) +
          " • " +
          boxes.length +
          " detections • " +
          source,
      );
      await new Promise((ok) => setTimeout(ok, 0));
    }
    if (old !== data || !n) return;
    let count = tracks.slice(0, 10).reduce((s, p) => s + p.f.length, 0);
    if (!count) return say("No people detected. Try a clearer segment.");
    finishBall(tracks[10]);
    if (pan) refineCamera(camera, tracks);
    if (partialFrames.length) count += recoverPartial(tracks.slice(0, 10), partialFrames);
    let ball = tracks[10];
    let isolated = new Set(
      ball.f
        .filter(
          ([t], i, list) =>
            ball.sources[i][1] === "color + context" &&
            ![list[i - 1], list[i + 1]].some(
              (q) => q && Math.abs(q[0] - t) < 0.45,
            ),
        )
        .map((q) => q[0]),
    );
    for (let key of ["f", "k", "sources"])
      ball[key] = (ball[key] || []).filter((q) => !isolated.has(q[0]));
    if (!stop && $("arcs").checked) {
      const path = await airborne(a, begin, extraction ? Math.min(end, camera.at(-1).t + 1/rate) : end, old);
      if (data !== old) return;
      addFlight(ball, path);
    }
    snap();
    tracks.forEach((p) => {
      delete p.history;
      delete p.transform;
      delete p.prev;
      delete p.hist;
      delete p.shades;
      delete p.gallery;
    });
    data.players = tracks;
    data.camera = camera;
    data.auto = true;
    data.demo = false;
    ui();
    last = "";
    jump(begin);
    let report =
      n +
      " samples • " +
      count +
      " player tags • " +
      tracks[10].f.length +
      " ball candidates • " +
      camera.filter((a) => a.H).length +
      " mapped frames. Review IDs and calibration.";
    const release = ball.sources.find((q) => q[1] === "flight");
    if (release) jump(release[0]);
    say(report);
    $("foot").textContent = report + " Undo restores previous tracks.";
  } catch (err) {
    say("Scan failed. " + err);
    console.error(err);
  } finally {
    gray?.delete();
    a.removeAttribute("src");
    a.load();
    running = false;
    $("scan").disabled = typeof detectorPool === "undefined";
    $("scan").textContent = $("scan").disabled ? "Models excluded" : "Auto track";
  }
}
$("pro").onchange = async (e) => {
  try {
    let d = JSON.parse(await e.target.files[0].text());
    if (d.extraction !== 2 || Math.abs(d.duration - dur()) > 0.2)
      throw Error("Use matching film and engine JSON");
    await scan(d);
  } catch (err) {
    say(String(err));
  }
  e.target.value = "";
};

// Keep only small candidate lists and three frames. Airborne samples stay in image space.
async function airborne(a, start, end, project) {
  const rate = 15,
    shots = $("shotPriority").checked ? [] : null,
    frames = [[]],
    canvas = document.createElement("canvas");
  // Align priority shots with the scan clock. Legacy flight uses film time zero.
  if (!shots) start = Math.ceil(start * rate - 1e-6) / rate;
  canvas.width = 512;
  canvas.height = 288;
  const g = canvas.getContext("2d", { willReadFrequently: true }),
    s = Math.min(512 / a.videoWidth, 288 / a.videoHeight),
    w = a.videoWidth * s,
    h = a.videoHeight * s;
  let before, mid;
  for (let i = 0; start + i / rate < end && !stop && data === project; i++) {
    await new Promise((yes, no) => {
      a.onseeked = yes;
      a.onerror = no;
      a.currentTime = decodeTime(start + i / rate, a.duration);
    });
    g.drawImage(a, (512 - w) / 2, (288 - h) / 2, w, h);
    const next = g.getImageData(0, 0, 512, 288).data;
    if (shots) shots.push(Flight.shotCandidates(next));
    if (before) frames.push(Flight.candidates(before, mid, next));
    before = mid;
    mid = next;
    if (i % 6 === 0)
      say("Checking flight paths • " + fmt(a.currentTime) + " / " + fmt(end));
  }
  const preferred = shots ? Flight.shotPaths(shots, rate) : [];
  const used = new Set(preferred.map(row => row[0]));
  const combined = preferred.concat(Flight.paths(frames).filter(([i]) => !used.has(i)));
  return combined.map(([i, x, y]) => [
    start + i / rate,
    (100 * x) / 512,
    (100 * y) / 288,
    used.has(i),
  ]);
}
// The display interpolates only. Never serialize inferred positions as samples.
function correctBall(ball, t, x, y) {
  const marks = (ball.sources || []).filter(q => q[1] === "manual" && Math.abs(t-q[0]) <= .45);
  const lo = Math.min(t, ...marks.map(q => q[0]).filter(u => u < t).slice(-1));
  const hi = Math.max(t, ...marks.map(q => q[0]).filter(u => u > t).slice(0,1));
  const keep = ([u]) => Math.abs(t-u) >= .001 && (u <= lo || u >= hi);
  for (const key of ["f", "sources", "k"]) ball[key] = (ball[key] || []).filter(keep);
  ball.f.push([t, x*100, y*100]);
  ball.sources.push([t, "manual"]);
  for (const key of ["f","sources"]) ball[key].sort((a,b) => a[0]-b[0]);
}
function addFlight(ball, points) {
  if (!points.length) return;
  for (const [t, x, y, preferred] of points) {
    const near = ([u]) => Math.abs(u-t) < .032;
    if (ball.f.some(near)) {
      if (!preferred || ball.sources.some(q => near(q) && q[1] === "manual")) continue;
      for (const key of ["f","sources","k"]) ball[key] = (ball[key] || []).filter(q => !near(q));
    }
    ball.f.push([t, x, y]);
    ball.sources.push([t, "flight"]);
  }
  ball.sources.sort((a, b) => a[0] - b[0]);
  ball.f.sort((a, b) => a[0] - b[0]);
}

$("otherFilm").onchange = async event => {
  const file=event.target.files[0], first=data, player=sel();
  event.target.value="";
  if(!file)return;
  try {
    const second=JSON.parse(await file.text());
    if(first!==data||player!==sel()||running)throw Error("Retry after choosing the player and finishing the scan.");
    const other=second.players[$("otherSlot").valueAsNumber-1];
    const centre=id=>$(id).value.split(",").map(s=>s.trim()?Number(s):NaN);
    if(!player || player.team===2)throw Error("Choose a player first.");
    const primary=Motion.cameraTrack(first,player,centre("camA"),0);
    const incoming=Motion.cameraTrack(second,other,centre("camB"),$("sync").valueAsNumber);
    const distinct=v=>Math.hypot(...v.center.map((x,i)=>x-incoming.center[i]))>.05;
    if(!distinct(primary))throw Error("Use distinct camera centres.");
    const prior=(player.views||[]).slice(1).filter(distinct);
    const apart=v=>Math.hypot(...v.center.map((x,i)=>x-primary.center[i]))>.05;
    if(!prior.every(apart))throw Error("First centre matches an existing view. Clear views and retry.");
    const views=[primary,...prior,incoming];
    if(views.length>6)throw Error("Up to six cameras per player.");
    if(!views.slice(0,-1).some(v=>Motion.combineViews([v,incoming]).length))
      throw Error("No calibrated overlap with the new view.");
    const frames=Motion.combineViews(views);
    if(!frames.length)throw Error("No usable pairs. Check calibration, player slots and synchronization.");
    const offset=$("sync").valueAsNumber;
    const alternate=(other.k||[]).filter(([t,x,y])=>Number.isFinite(t)&&
      Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=94&&y>=0&&y<=50)
      .map(([t,x,y])=>[t-offset,x,y]).sort((a,b)=>a[0]-b[0]);
    snap();
    player.views=views;
    incoming.floor=alternate;
    player.alternate=views.slice(1).flatMap(v=>v.floor||[]).sort((a,b)=>a[0]-b[0]);
    player.stereo=frames;
    last="";
    say(views.length+" cameras, "+frames.length+" paired poses saved for #"+player.n+". Export JSON to retain 3D joints.");
  } catch(e){say("Pairing failed. "+e.message);}
};

function nextGap(){
  const p=sel();
  if(!p || p.team===2)return say("Select a player first.");
  const gaps=p.f.filter(([t],i)=>i && t-p.f[i-1][0]>1.1);
  const row=gaps.find(([t])=>t>time()+.05)||gaps[0];
  if(!row)return say("No gaps longer than 1.1 seconds in this track.");
  v.pause(); jump(row[0]);
  say("Review #"+p.n+" at "+fmt(row[0])+". Use Swap IDs from frame if the returning player has a different slot.");
}

function exportJoints(){
  const lines=["seconds,slot,coco_index,length_ft,width_ft,height_ft,max_ray_gap_ft,agreeing_pairs"];
  ps().forEach((player,i)=>{
    for(const [t,points] of player.stereo||[])points.forEach((q,j)=>{
      if(q && [t,...q].every(Number.isFinite))lines.push([t,i+1,j,...q.slice(0,4),q[4]??1].join(","));
    });
  });
  if(lines.length===1)return alert("Pair calibrated camera views in Studio first.");
  const a=document.createElement("a");
  a.download="triangulated-joints.csv";
  a.href=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/csv"}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

function clearViews(){
  const p=sel();
  if(!p?.stereo?.length)return say("Choose a paired player.");
  snap();
  delete p.stereo;
  delete p.views;
  delete p.alternate;
  last="";
  say("Camera pairing cleared. Undo restores it.");
}
