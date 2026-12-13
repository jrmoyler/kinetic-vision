// Coordinates in feet: court length, court width, height.
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function ray(camera, H, q) {
  if (
    !q ||
    q[2] < 0.55 ||
    !(q[0] >= 0 && q[0] < 960 && q[1] >= 0 && q[1] < 540)
  )
    return;
  const [a, b, c, d, e, f, g, h] = H,
    x = q[0] / 960,
    y = q[1] / 540,
    w = g * x + h * y + 1;
  // Keep the homogeneous direction. Dividing by w flips a ray above
  // the horizon and loses horizontal rays for low sideline cameras.
  // An upright court view has forward floor rays near the bottom centre.
  const sign = Math.sign(0.5 * g + h + 1);
  const dir = [
    a * x + b * y + c - w * camera[0],
    d * x + e * y + f - w * camera[1],
    -w * camera[2],
  ];
  const length = Math.hypot(...dir);
  if (!sign || !(length > 1e-9)) return;
  return dir.map((v) => sign * v / length);
}
export function triangulate(a, b, H, G, p, q) {
  const u = ray(a, H, p),
    v = ray(b, G, q);
  if (!u || !v) return null;
  const delta = sub(b, a),
    cos = dot(u, v),
    den = 1 - cos * cos;
  if (!(den > 0.03)) return null;
  const s = (dot(delta, u) - cos * dot(delta, v)) / den;
  const t = cos * s - dot(delta, v);
  if (!(s > 0 && t > 0)) return null;
  const left = a.map((x, i) => x + s * u[i]),
    right = b.map((x, i) => x + t * v[i]);
  const error = Math.hypot(...sub(left, right));
  const point = left.map((x, i) => (x + right[i]) / 2);
  if (
    error > 0.45 ||
    point[2] < -0.4 ||
    point[2] > 13 ||
    !point.every(Number.isFinite)
  )
    return null;
  return [...point, error];
}

export function nearestRow(rows, t, key) {
  let l = 0,
    r = rows.length;
  while (l < r) {
    const i = (l + r) >> 1;
    if (rows[i][key] < t) l = i + 1;
    else r = i;
  }
  const a = rows[l - 1],
    b = rows[l];
  return !a || (b && b[key] - t < t - a[key]) ? b : a;
}
function mapping(project, t) {
  const row = nearestRow(project.camera || [], t, "t");
  return row && Math.abs(row.t - t) < 0.051 ? row.H : null;
}
export function reconstruct(first, second, p, q, a, b, offset) {
  for (const c of [a, b])
    if (c.length !== 3 || !c.every(Number.isFinite) || c[2] <= 0)
      throw Error("Enter both camera centres in feet.");
  if (!Number.isFinite(offset) || !p?.joints?.length || !q?.joints?.length)
    throw Error(
      "Choose two player tracks with pose samples and a time offset.",
    );
  const result = [];
  for (const [t, pose] of p.joints) {
    const row = nearestRow(q.joints, t + offset, 0);
    if (!row || Math.abs(row[0] - t - offset) > 0.035) continue;
    const H = mapping(first, t),
      G = mapping(second, row[0]);
    if (!H || !G) continue;
    const points = pose.map((v, i) => triangulate(a, b, H, G, v, row[1][i]));
    const [ls, rs, lh, rh] = [5, 6, 11, 12].map((i) => points[i]);
    if (!ls || !rs || !lh || !rh) continue;
    const span = Math.hypot(...sub(lh, rh)),
      trunk = Math.hypot(...sub(ls, lh));
    if (span < 0.18 || span > 2.1 || trunk < 0.65 || trunk > 3.2) continue;
    for (const [i, j] of [
      [5, 7],
      [6, 8],
      [7, 9],
      [8, 10],
      [11, 13],
      [12, 14],
      [13, 15],
      [14, 16],
    ]) {
      if (
        !points[i] ||
        !points[j] ||
        Math.hypot(...sub(points[i], points[j])) > 2.6
      )
        points[j] = null;
    }
    result.push([t, points]);
  }
  return result;
}

// Store only the selected track and the transforms needed to repeat pairing.
export function cameraTrack(project, player, center, offset) {
  if (
    !Number.isFinite(offset) ||
    !player?.joints?.length ||
    center.length !== 3 ||
    !center.every(Number.isFinite) ||
    center[2] <= 0
  )
    throw Error("Check player, camera position and time offset.");
  const camera = [],
    joints = [];
  for (const [stamp, pose] of player.joints) {
    const t = stamp - offset,
      H = mapping(project, stamp);
    if (
      !Number.isFinite(t) ||
      !Array.isArray(H) ||
      H.length !== 8 ||
      !H.every(Number.isFinite) ||
      pose.length !== 17
    )
      continue;
    camera.push({ t, H });
    joints.push([t, pose]);
  }
  if (!joints.length)
    throw Error("No calibrated pose samples for this camera.");
  return { camera, joints, center };
}

function consensus(points) {
  const candidates = points.filter(Boolean);
  if (!candidates.length) return null;
  // Prefer agreement among pair solutions over a single small ray residual.
  const groups = candidates.map((p) =>
    candidates.filter(
      (q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 0.5,
    ),
  );
  groups.sort((a, b) => b.length - a.length || a[0][3] - b[0][3]);
  const cluster = groups[0];
  if (candidates.length > 1 && cluster.length === 1) return null;
  const mean = [0, 1, 2].map(
    (i) => cluster.reduce((sum, p) => sum + p[i], 0) / cluster.length,
  );
  return [...mean, Math.max(...cluster.map((p) => p[3])), cluster.length];
}

export function combineViews(views) {
  const samples = [];
  for (let i = 0; i < views.length; i++)
    for (let j = i + 1; j < views.length; j++) {
      const a = views[i],
        b = views[j];
      const frames = reconstruct(a, b, a, b, a.center, b.center, 0);
      for (const [t, points] of frames) samples.push({ t, points });
    }
  samples.sort((a, b) => a.t - b.t);
  const result = [];
  for (let i = 0; i < samples.length;) {
    const t = samples[i].t,
      group = [];
    while (i < samples.length && samples[i].t - t <= 0.035)
      group.push(samples[i++]);
    const points = Array.from({ length: 17 }, (_, k) =>
      consensus(group.map((q) => q.points[k])),
    );
    if ([5, 6, 11, 12].every((k) => points[k])) result.push([t, points]);
  }
  return result;
}
