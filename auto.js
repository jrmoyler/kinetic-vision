let cal = null,
  session,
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
function fit(src, dst, threshold, min = 8) {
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
    return { H: Array.from(H.data64F).slice(0, 8), count };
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
    let m = fit(src, dst, 0.009, 12);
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
    .filter((b) => !b.ball && b.h > 0.095)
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
// Multi-scale color contrast on circular support. Reject warm flooring, thin skin regions and static rims.
const chroma = new Float32Array(640 * 360);
function ballShapes(px) {
  for (let i = 0; i < chroma.length; i++) {
    let r = px[4 * i],
      g = px[4 * i + 1],
      b = px[4 * i + 2];
    chroma[i] = clamp(
      (Math.min((r - g) * 1.15, r - b) - Math.max(0, r - 139) * 0.75 - 28) / 23,
      0,
      1,
    );
  }
  let out = [];
  for (let R of [4, 6, 8, 10, 12]) {
    let d = Math.round(R * 1.4),
      e = Math.round(R * 0.99),
      s = Math.round(R * 0.43),
      a = [d, -d, d * 640, -d * 640, e * 641, -e * 641, e * 639, -e * 639],
      best = 0,
      pos;
    for (let y = 18; y < 342; y++)
      for (let x = 18; x < 622; x++) {
        let n = y * 640 + x;
        if (chroma[n] < 0.6 || (x < 104 && y < 95)) continue;
        let score = 0;
        for (let j = -s; j <= s; j++)
          for (let i = -s; i <= s; i++)
            score += chroma[n + j * 640 + i] / (2 * s + 1) ** 2;
        if (score < 0.65) continue;
        for (let i of a) score -= 0.144 * chroma[n + i];
        if (score > best) {
          best = score;
          pos = n;
        }
      }
    if (best > 0.72)
      out.push({
        x: (pos % 640) / 640,
        y: Math.floor(pos / 640) / 360,
        h: (2 * R) / 360,
        w: (2 * R) / 640,
        score: best,
        shape: true,
        ball: true,
        R,
      });
  }
  return out;
}
// Keep two observations in the current camera frame, including across missed samples.
function predictBall(history,t,M){
 if(M){
  const [a,b,c,d,e,f,g,h]=M
  const inv=[e-f*h,c*h-b,b*f-c*e,f*g-d,a-c*g,c*d-a*f,d*h-e*g,b*g-a*h].map(x=>x/(a*e-b*d))
  for(const q of history){
   const pos=project(inv,q.x,q.y)
   if(!pos.every(Number.isFinite)){history.length=0;return null}
   ;[q.x,q.y]=pos
  }
 }
 const last=history.at(-1), prior=history.at(-2)
 if(!last||t-last.t>.52)return null
 const gap=prior?last.t-prior.t:0
 const gain=gap>0&&gap<.45?Math.min(1,(t-last.t)/gap)*.65:0
 return ['x','y'].map(k=>last[k]+gain*(last[k]-(prior||last)[k]))
}
function chooseBall(p,boxes,t,px,M){
 const prediction=predictBall(p.history??=[],t,M)

  let neural = boxes.filter(
    (b) =>
      b.ball &&
      b.h > 0.009 &&
      b.h < 0.14 &&
      b.w / b.h > 0.21 &&
      b.w / b.h < 1.1,
  );
  let candidates = neural.concat(ballShapes(px)),
    a = p.f.at(-1),

    dt = a ? t - a[0] : 10;
  for (let b of candidates) {
    let o = (Math.round(b.y * 359) * 640 + Math.round(b.x * 639)) * 4;
    let red = px[o] - px[o + 2],
      warm = px[o] - px[o + 1],
      near = boxes.some(
        (q) =>
          !q.ball &&
          Math.abs(q.x - b.x) < q.w * 1.3 &&
          b.y < q.y + 0.04 &&
          b.y > q.y - q.h * 1.3,
      );
    let distance = prediction
      ? Math.hypot(b.x - prediction[0], (b.y - prediction[1]) * .6)
      : 1;
    if (b.shape) {
      let backed = neural.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < 0.035);
      if (dt < 0.51 && distance > 0.23) continue;
      if (
        !backed &&
        !(
          (b.R >= 8 && b.score > 0.87 && near) ||
          (b.R >= 6 && distance < 0.14 && b.score > 0.74)
        )
      )
        continue;
      b.rank =
        b.score + 0.008 * b.R + (backed ? 0.32 : 0) - Math.min(distance, 0.28);
    } else {
      if (
        b.w / b.h < 0.34 ||
        warm < 29 ||
        red < 29 ||
        (dt < 0.51 && distance > 0.23)
      )
        continue;
      b.rank = b.score + (near ? 0.12 : 0) - Math.min(distance, 0.28);
    }
  }
  for (const b of candidates) if (b.rank && Motion.nearHand(b, boxes)) b.rank += .12;
  let best = candidates
    .filter((b) => b.rank > 0.31)
    .sort((a, b) => b.rank - a.rank)[0];
  if (best) {
    if (best.shape && p.transform) {
      let q = project(p.transform, best.x, best.y);
      if (q[0] >= 0 && q[0] <= 94 && q[1] >= 0 && q[1] <= 50) best.xy = q;
    }
    p.history.push({t, x: best.x, y: best.y});
    if (p.history.length > 2) p.history.shift();
    record(p, best, t);
    p.sources.push([t, best.shape ? "color + context" : "detector"]);
  }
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
let poser;
const buf = document.createElement("canvas");
buf.width = buf.height = 640;
async function infer(px, model, isPose) {
  let N = 640 * 640,
    T = new Float32Array(N * 3);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 3; j++) T[i + N * j] = px[i * 4 + j] / 255;
  let r = await model.run({
      [model.inputNames[0]]: new ort.Tensor("float32", T, [1, 3, 640, 640]),
    }),
    D = r[model.outputNames[0]].data,
    B = [];
  for (let i = 0; i < 8400; i++) {
    let score = D[4 * 8400 + i],
      ball = !isPose && D[36 * 8400 + i] > 0.066 && D[36 * 8400 + i] > score;
    if (!ball && score < (isPose ? .14 : .24)) continue;
    let x = D[i],
      y = D[8400 + i],
      W = D[16800 + i],
      H = D[25200 + i],
      u = x / 640,
      v = (y + H * (ball ? 0 : 0.5) - 140) / 360;
    if (u < 0 || u > 1 || v < 0 || v > 1 || (!ball && H < 34)) continue;
    let b = {
      x: u,
      y: v,
      w: W / 640,
      h: H / 360,
      ball,
      score: ball ? D[36 * 8400 + i] : score,
    };
    if (isPose)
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
async function scan(extraction = null) {
  if (running) {
    stop = true;
    return;
  }
  if (data.real) return say("Open real footage first.");
  if (!v.videoWidth) return say("Wait for the film to load.");
  const top = $("topBound").valueAsNumber / 100, bottom = $("bottomBound").valueAsNumber / 100;
  if (!(top >= 0 && top < bottom && bottom <= 1)) return say("Choose increasing foot bounds between 0 and 100%.");
  v.pause();
  running = true;
  stop = false;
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
      ort.env.wasm.numThreads = 1;
      if (!session)
        session = await ort.InferenceSession.create("yolov8n.onnx", {
          executionProviders: ["wasm"],
        });
      if (pose && !poser)
        poser = await ort.InferenceSession.create("pose.onnx", {
          executionProviders: ["wasm"],
        });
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
    const rate = +$("scanRate").value;
    for (let i = 0; !stop && old === data; i++) {
      let f = extraction?.frames[i],
        t = f ? f.t : begin + i / rate;
      if (t >= end || (extraction && !f)) break;
      await new Promise((ok, no) => {
        a.onseeked = ok;
        a.onerror = no;
        a.currentTime = t;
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
                a.currentTime = from + ((t - from) * j) / 6;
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
        let pixels = c.getImageData(0, 0, 640, 640).data;
        B = await infer(pixels, session, false);
        if (pose) B.push(...(await infer(pixels, poser, true)));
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
    if (pan) refineCamera(camera, tracks);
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
      const path = await airborne(a, begin, end, old);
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
    $("scan").textContent = "Auto track";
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
    frames = [[]],
    canvas = document.createElement("canvas");
  // Lock the detector clock to the film origin, independent of decoder seek offsets.
  start = Math.ceil(start * rate - 1e-6) / rate;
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
      a.currentTime = start + i / rate;
    });
    g.drawImage(a, (512 - w) / 2, (288 - h) / 2, w, h);
    const next = g.getImageData(0, 0, 512, 288).data;
    if (before) frames.push(Flight.candidates(before, mid, next));
    before = mid;
    mid = next;
    if (i % 6 === 0)
      say("Checking flight paths • " + fmt(a.currentTime) + " / " + fmt(end));
  }
  return Flight.paths(frames).map(([i, x, y]) => [
    start + i / rate,
    (100 * x) / 512,
    (100 * y) / 288,
  ]);
}
function addFlight(ball, points) {
  if (!points.length) return;
  for (const [t, x, y] of points) {
    if (ball.f.some((q) => Math.abs(q[0] - t) < 0.032)) continue;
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
