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
  // Use separate color evidence for a ball against wood and a bright
  // circular outline. Store only sparse maxima for linking to a confirmed arc.
  function edgeObservations(px) {
    const warm = new Float32Array(W * H),
      gold = new Float32Array(W * H),
      out = [];
    for (let i = 0; i < warm.length; i++) {
      const r = px[4 * i],
        g = px[4 * i + 1],
        b = px[4 * i + 2];
      warm[i] = Math.max(
        0,
        Math.min(
          1,
          (r - g - 20) / 30,
          (r - b - 32) / 30,
          (r - 55) / 35,
          (205 - g) / 65,
          (g - 23) / 23,
          (r - g - 0.8 * (g - b)) / 22,
        ),
      );
      gold[i] = Math.max(0, Math.min(1, (r + g - b - 135) / 90, (g - 70) / 50));
    }
    for (let y = 10; y < H - 10; y++) {
      for (let x = 10; x < W - 10; x++) {
        const i = x + W * y;
        if (
          warm[i] < 0.3 &&
          gold[i] < 0.25 &&
          gold[i + 6] < 0.35 &&
          gold[i - 6] < 0.35
        )
          continue;
        let inside = 0,
          outside = 0,
          rim = 0,
          contrast = 0;
        for (let j = 0; j < 16; j++) {
          inside += warm[i + rings[1][1][j]];
          outside += warm[i + rings[1][3][j]];
          rim += Math.max(
            gold[i + rings[2][2][j]],
            gold[i + rings[4][2][j]],
            gold[i + rings[3][2][j]],
          );
          contrast += gold[i + rings[3][3][j]];
        }
        const a = (inside - 0.65 * outside) / 16,
          b = (rim - 0.68 * contrast) / 16;
        // A dark basketball can lose its outline where hands cross it.
        // Require both a compact warm centre and a lighter surround.
        let dark = 0;
        if (warm[i] > 0.2 && px[4 * i + 1] < 140) {
          let solid = 0,
            light = 0;
          for (let j = 0; j < 16; j++) {
            const u = 4 * (i + rings[1][2][j]),
              v = 4 * (i + rings[1][3][j]);
            const d = px[u] - px[u + 1];
            if (
              d >= 22 &&
              d <= 64 &&
              px[u + 1] - px[u + 2] >= 6 &&
              px[u + 1] < 138 &&
              px[u + 1] > 39
            )
              solid++;
            if (px[v + 1] > px[4 * i + 1] + 46) light++;
          }
          if (solid >= 13 && light >= 9 && solid + 0.6 * light >= 22)
            dark = (solid + 0.6 * light) / 25.6;
        }
        if (a > 0.38 || b > 0.4 || dark)
          out.push([x, y, Math.max(a, b, dark), dark]);
      }
    }
    const kept = [];
    for (const p of out.sort((a, b) => b[2] - a[2])) {
      if (!kept.some((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 25))
        kept.push(p);
      if (kept.length >= 90) break;
    }
    return kept;
  }
  // Extend a supported arc from either end. Velocities rank measurements
  // only. Skipped images never become positions in the saved track.
  function extendShot(path, frames, dir, used, dt) {
    const seed = dir < 0 ? path.slice(0, 3).reverse() : path.slice(-3);
    if (seed[2][2] <= seed[0][2]) return [];
    let states = [{ p: seed, s: 0 }],
      best = states[0];
    for (let n = 1; n <= Math.ceil(12 / dt); n++) {
      const i = seed[2][0] + dir * n;
      if (!frames[i] || used.has(i)) break;
      const next = [];
      for (const { p, s } of states) {
        const [j, x, y] = p.at(-1),
          [k, u, v] = p.at(-2);
        const gap = Math.abs(i - j),
          step = Math.abs(j - k);
        if (gap < 3) next.push({ p, s: s - 0.16 });
        for (const [a, b, q, dark] of frames[i].edges || []) {
          const dx = (a - x) / gap,
            dy = (b - y) / gap;
          if (
            (!dark && dy < 2 * dt) ||
            dy < -2 * dt ||
            dy > 24 * dt ||
            Math.abs(dx) > 13 * dt
          )
            continue;
          const acceleration = Math.hypot(
            dx - (x - u) / step,
            dy - (y - v) / step - dt * dt,
          );
          if (acceleration > (dark ? 22 : 14) * dt) continue;
          const score =
            s +
            q -
            0.31 -
            ((dark ? 0.018 : 0.034) * acceleration) / dt -
            (0.009 * Math.abs(dx)) / dt;
          const candidate = { p: [...p, [i, a, b]], s: score };
          if (score > best.s) best = candidate;
          next.push(candidate);
        }
      }
      states = next.sort((a, b) => b.s - a.s).slice(0, 24);
    }
    return best.s > 0.25 ? best.p.slice(3) : [];
  }
  // Large foreground balls have a dense brown interior and an abrupt
  // boundary. Keep this proposal family separate from the smaller shots.
  function passDiscs(px) {
    const large = rings.slice(-2);
    const skin = new Float32Array(W * H),
      out = [];
    for (let i = 0; i < skin.length; i++) {
      const r = px[i * 4],
        g = px[i * 4 + 1],
        b = px[i * 4 + 2];
      skin[i] = Math.max(
        0,
        Math.min(
          1,
          (r - 55) / 30,
          (185 - r) / 46,
          (r - g - 17) / 18,
          (g - b - 9) / 15,
          (76 - r + g) / 25,
          (g - 18) / 20,
        ),
      );
    }
    for (let y = 17; y < H - 17; y += 2)
      for (let x = 17; x < W - 17; x += 2) {
        const i = y * W + x;
        if (skin[i] < 0.55) continue;
        for (const [r, inner, edge, outer] of large) {
          let inside = 0,
            rim = 0,
            background = 0;
          for (let j = 0; j < 16; j++) {
            inside += skin[i + inner[j]];
            rim += skin[i + edge[j]];
            background += skin[i + outer[j]];
          }
          if (inside > 10 && rim > 7 && background < 9)
            out.push([x, y, r, (inside + rim - 0.9 * background) / 32]);
        }
      }
    const keep = [];
    for (const p of out.sort((a, b) => b[3] - a[3])) {
      if (!keep.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 10))
        keep.push(p);
      if (keep.length >= 12) break;
    }
    return keep;
  }
  // A fast transfer must have sustained motion in one direction.
  // Track back to the holder but stop at a bounce, collision or cut.
  function passPaths(frames, dt) {
    let runs = [],
      prev = [];
    for (const [i, frame] of frames.entries()) {
      const next = [];
      for (const [x, y, r, s] of frame.discs || []) {
        if (s < 0.68) continue;
        const row = [i, x, y, r, s];
        next.push([row]);
        for (const path of prev) {
          const [, u, v, w] = path.at(-1),
            dx = x - u,
            dy = y - v;
          if (
            Math.abs(dx) < 17 * dt ||
            Math.abs(dx) > 54 * dt ||
            Math.abs(dy) > 16 * dt ||
            Math.abs(r - w) > 2
          )
            continue;
          if (path.length >= 2) {
            const [, a, b] = path.at(-2);
            if (
              dx * (u - a) <= 0 ||
              Math.hypot(dx - u + a, dy - v + b) > 20 * dt
            )
              continue;
          }
          const p = [...path, row];
          next.push(p);
          if (
            p.length >= 4 &&
            p.reduce((s, q) => s + q[4], 0) / p.length > 0.82
          )
            runs.push(p);
        }
      }
      prev = next.sort((a, b) => b.length - a.length).slice(0, 32);
    }
    const used = new Set(),
      out = [];
    for (const run of runs.sort((a, b) => b.length - a.length)) {
      if (run.some(([i]) => used.has(i))) continue;
      const segment = run.slice();
      for (let j = 0; j < Math.ceil(8 / dt); j++) {
        const [i, x, y] = segment[0];
        if (i === 0 || used.has(i - 1)) break;
        const p = frames[i - 1].discs?.find(
          ([a, b, r, s]) => s > 0.72 && Math.hypot(x - a, y - b) < 12 * dt,
        );
        if (!p) break;
        segment.unshift([i - 1, ...p]);
      }
      for (const [i, x, y] of segment) {
        used.add(i);
        out.push([i, x, y]);
      }
    }
    return out;
  }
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
    keep.edges = edgeObservations(px);
    keep.discs = passDiscs(px);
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
    const acceptedArcs = [];
    const used = new Set(),
      out = [];
    for (const { path } of found.sort((a, b) => b.value - a.value)) {
      if (path.some((q) => used.has(q[0]))) continue;
      acceptedArcs.push(path);
      for (const [i, x, y] of path) {
        used.add(i);
        out.push([i, x, y]);
      }
    }
    // Reserve all reliable core observations first. Require a visible
    // descent before extending a release so cutaways cannot seed a new path.
    for (const path of acceptedArcs) {
      const apex = Math.min(...path.map((row) => row[2]));
      if (path.at(-1)[2] - apex < H * 0.075) continue;
      for (const dir of [-1, 1]) {
        for (const row of extendShot(path, frames, dir, used, dt)) {
          used.add(row[0]);
          out.push(row);
        }
      }
    }
    for (const row of passPaths(frames, dt))
      if (!used.has(row[0])) out.push(row);
    return out.sort((a, b) => a[0] - b[0]);
  }
  return { candidates, paths, shotCandidates, shotPaths };
})();
if (typeof module !== "undefined") module.exports = Flight;
