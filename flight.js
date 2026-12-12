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
  return { candidates, paths };
})();
if (typeof module !== "undefined") module.exports = Flight;
