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
  if (Math.abs(w) < 1e-7) return;
  const dir = sub(
    [(a * x + b * y + c) / w, (d * x + e * y + f) / w, 0],
    camera,
  );
  return dir.map((v) => v / Math.hypot(...dir));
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
