// Image-space pass for small airborne balls. No floor homography is valid for a ball in flight.
const Flight = (() => {
  const W = 512,
    H = 288;
  function candidates(a, b, c) {
    const mask = new Uint8Array(W * H),
      result = [];
    for (let i = 2 * W; i < W * 0.48 * H; i++) {
      const j = 4 * i,
        x = i % W;
      if (x < 4 || x > W - 5) continue;
      const R = b[j],
        G = b[j + 1],
        B = b[j + 2],
        v = R + 2 * G + B;
      if (R < 32 || R > 192 || G > R + 2 || B > R + 8 || G > 132) continue;
      const d = Math.min(
        a[j] + 2 * a[j + 1] + a[j + 2] - v,
        c[j] + 2 * c[j + 1] + c[j + 2] - v,
      );
      if (d > 43) mask[i] = 1;
    }
    for (let i = 2 * W; i < mask.length; i++)
      if (mask[i]) {
        const q = [i];
        mask[i] = 0;
        let l = W,
          r = 0,
          u = H,
          d = 0,
          red = 0,
          sx = 0,
          sy = 0;
        for (let j = 0; j < q.length; j++) {
          let k = q[j],
            x = k % W,
            y = Math.floor(k / W);
          l = Math.min(l, x);
          r = Math.max(r, x);
          u = Math.min(u, y);
          d = Math.max(d, y);
          sx += x;
          sy += y;
          red += b[k * 4] - b[k * 4 + 1];
          for (let h of [k - 1, k + 1, k - W, k + W])
            if (mask[h]) {
              q.push(h);
              mask[h] = 0;
            }
        }
        const w = r - l + 1,
          h = d - u + 1,
          n = q.length;
        if (
          n >= 6 &&
          w >= 2 &&
          h >= 2 &&
          w <= 17 &&
          h <= 17 &&
          w / h > 0.34 &&
          w / h < 2.9 &&
          n / (w * h) > 0.32 &&
          red / n > 4
        )
          result.push([sx / n, sy / n, n, red / n]);
      }
    return result.sort((a, b) => b[2] - a[2]).slice(0, 18);
  }
  function paths(frames) {
    const proposals = [];
    for (let i = 0; i < frames.length - 5; i++) {
      for (
        let span = 6;
        span <= Math.min(18, frames.length - 1 - i);
        span += 2
      ) {
        let mid = span / 2;
        for (let a of frames[i])
          for (let c of frames[i + span]) {
            let vx = (c[0] - a[0]) / span;
            if (Math.abs(vx) < 1.6 || Math.abs(vx) > 36) continue;
            for (let b of frames[i + mid]) {
              if (Math.abs(a[0] + mid * vx - b[0]) > 5) continue;
              let g = (a[1] + c[1] - 2 * b[1]) / (mid * mid),
                vy = (c[1] - a[1]) / span - (g * span) / 2;
              if (g < 0.26 || g > 5 || vy > 4 || vy + g * span < 3) continue;
              let path = [],
                err = 0;
              for (let j = 0; j <= span; j++) {
                let x = a[0] + j * vx,
                  y = a[1] + vy * j + (g * j * j) / 2,
                  best = 5,
                  point;
                for (let q of frames[i + j]) {
                  let delta = Math.hypot(x - q[0], y - q[1]);
                  if (delta < best) {
                    best = delta;
                    point = q;
                  }
                }
                if (point) {
                  path.push([i + j, ...point]);
                  err += best;
                }
              }
              if (
                path.length < Math.max(8, Math.ceil((span + 1) * 0.64)) ||
                err / path.length > 2.7
              )
                continue;
              const apex = Math.min(...path.map((q) => q[2]));
              if (apex > H * 0.31 || c[1] - apex < 13 || a[1] - apex < 7)
                continue;
              proposals.push({ path, score: path.length - err / 10 });
            }
          }
      }
    }
    let accepted = [],
      used = new Set();
    for (let { path } of proposals.sort((a, b) => b.score - a.score)) {
      if (path.some(([j]) => used.has(j))) continue;
      for (let p of path) {
        accepted.push(p);
        used.add(p[0]);
      }
    }
    return accepted.sort((a, b) => a[0] - b[0]);
  }
  // Color and shape observations for near-vertical shots, including slow
  // motion around the apex. No motion mask or initial ball position needed.
  const rings = [4, 5, 6, 7, 8, 10, 12].map((radius) => {
    function ring(r) {
      return Array.from(
        { length: 16 },
        (_, j) =>
          Math.round(Math.cos((j * Math.PI) / 8) * r) +
          W * Math.round(Math.sin((j * Math.PI) / 8) * r),
      );
    }
    return [
      radius,
      ring(radius * 0.45),
      ring(radius * 0.8),
      ring(radius * 1.38),
    ];
  });
  function shotCandidates(px) {
    const mask = new Float32Array(W * H),
      support = [],
      result = [];
    for (let i = 0; i < mask.length; i++) {
      const r = px[4 * i],
        g = px[4 * i + 1],
        b = px[4 * i + 2];
      mask[i] = Math.max(
        0,
        Math.min(
          1,
          (Math.min(r, g) - b - 14) / 20,
          (r - 125) / 40,
          (55 - Math.abs(g - r)) / 28,
        ),
        Math.min(
          1,
          (r - g - 4) / 20,
          (g - b + 4) / 16,
          (r - 56) / 25,
          (239 - r) / 26,
        ),
      );
      if (mask[i] > 0.55 && i % 2 === 0) support.push(i);
    }
    for (const [radius, inner, edge, outer] of rings) {
      const pad = Math.ceil(radius * 1.4);
      for (const i of support) {
        const x = i % W,
          y = Math.floor(i / W);
        if (x < pad || y < pad || x >= W - pad || y >= H - pad) continue;
        let mass = 0;
        for (const d of inner) mass += mask[i + d];
        if (mass < 8) continue;
        for (const d of edge) mass += mask[i + d];
        if (mass < 16) continue;
        for (const d of outer) mass -= 1.8 * mask[i + d];
        if (mass > 12) result.push([x, y, radius, mass / 32]);
      }
    }
    const keep = [];
    for (const p of result.sort((a, b) => b[3] - a[3])) {
      if (
        keep.some(
          (q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(p[2], q[2]),
        )
      )
        continue;
      keep.push(p);
      if (keep.length >= 50) break;
    }
    return keep;
  }
  // Link actual discs with smooth image velocity. Allow partial arcs ending
  // at the apex when the clip cuts or pauses. Never emit an extrapolation.
  function shotPaths(frames, rate = 15) {
    const found = [],
      dt = 15 / rate;
    let prev = [];
    for (let i = 0; i < frames.length; i++) {
      const next = [];
      for (const p of frames[i]) {
        let best = { path: [], value: 0 };
        for (const state of prev) {
          if (state.path.length >= Math.ceil(2 * rate)) continue;
          const last = state.path.at(-1),
            before = state.path.at(-2);
          const dx = p[0] - last[1],
            dy = p[1] - last[2];
          if (!before && dy > -4 * dt) continue;
          if (state.path.length <= 3 && (dy > -2 * dt || Math.abs(dx) > 9 * dt))
            continue;
          if (Math.abs(dx) > 20 * dt || Math.abs(dy) > 25 * dt) continue;
          const v = before
            ? Math.hypot(
                dx - last[1] + before[1],
                dy - last[2] + before[2] - dt * dt,
              )
            : 0;
          if (v > 12 * dt || Math.abs(p[2] - last[3]) > 6) continue;
          const value =
            state.value - v * 0.037 - 0.035 * Math.abs(p[2] - last[3]);
          if (value > best.value) best = { path: state.path, value };
        }
        const path = [...best.path, [i, ...p]].slice(-Math.ceil(2 * rate));
        const value = best.value + p[3] - 0.23;
        next.push({ path, value });
        if (path.length > 1)
          next.push({ path: [[i, ...p]], value: p[3] - 0.23 });
        if (path.length < 8 || p[1] > H * 0.6) continue;
        const apex = Math.min(...path.map((q) => q[2]));
        if (
          path[0][2] - path[6][2] < 24 * dt ||
          Math.abs(path[0][1] - path[6][1]) > 18 * dt
        )
          continue;
        if (
          apex > H * 0.3 ||
          path[0][2] - apex < H * 0.1 ||
          value / path.length < 0.16
        )
          continue;
        found.push({
          path,
          value:
            value +
            Math.min(5, (path[0][2] - apex) / 10) +
            Math.min(2, (p[1] - apex) / 15),
        });
      }
      prev = next;
    }
    const used = new Set(),
      out = [];
    for (const { path } of found.sort((a, b) => b.value - a.value)) {
      if (path.some((q) => used.has(q[0]))) continue;
      for (const [i, x, y] of path) {
        used.add(i);
        out.push([i, x, y]);
      }
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  return { candidates, paths, shotCandidates, shotPaths };
})();
if (typeof module !== "undefined") module.exports = Flight;
