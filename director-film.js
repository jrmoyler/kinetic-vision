// Director overlay. All geometry is in 960 x 540 stage pixels. The video is
// painted separately so seeking and comparison can use the same renderer.
(() => {
  const mint = "#44ffbf",
    amber = "#ffb54c",
    ink = "#081217",
    white = "#f7fbfa";
  const color = (p) => (p.team === 1 ? amber : mint);
  const bound = (v, a, b) => Math.min(b, Math.max(a, v));
  const upper = (v) =>
    String(v ?? "")
      .trim()
      .toUpperCase();
  const nearest = (rows, t) => Motion.nearestRow(rows || [], t, 0);

  function mark(s, p, t) {
    if (!p?.f?.length) return;
    const q = nearest(p.f, t);
    if (Math.abs(q[0] - t) > 0.225) return;
    // Snap within half a source frame. A video clock generally falls
    // between exact decimal timestamps even when showing that sample.
    const sampled = Math.abs(q[0] - t) <= 0.5 / (s.fps || (s.real ? 25 : 30));
    // The editor holds a final tag indefinitely and can bridge a manual
    // gap. Avoid either behavior in tactical replays.
    if (!sampled) {
      let l = 0,
        r = p.f.length;
      while (l < r) {
        const m = (l + r) >> 1;
        if (p.f[m][0] < t) l = m + 1;
        else r = m;
      }
      if (!l || !p.f[l] || p.f[l][0] - p.f[l - 1][0] > 0.45) return;
    }
    const xy = sampled ? q.slice(1) : s.at(p.f, t);
    if (!xy || !xy.slice(0, 2).every((v) => v >= 0 && v <= 100)) return;
    const measured = sampled && (!s.real || nearest(p.k, q[0])?.[4] === 1);
    const x = xy[0] * 9.6,
      y = xy[1] * 5.4;
    // Without a pose only the bottom of the bounding box is available.
    const pose = nearest(p.joints, t);
    const nose = pose && Math.abs(pose[0] - t) <= 0.105 && pose[1]?.[0];
    const height = nose?.[2] >= 0.5 ? y - nose[1] + 16 : y * 0.35;
    return { x, y, measured, h: bound(height, 56, 300), p };
  }

  // A small independent matte keeps destination-out from erasing the video.
  let matte;
  function spotlights(c, targets) {
    if (!targets.length) return;
    if (!matte) {
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 270;
      matte = canvas.getContext("2d");
    }
    matte.globalCompositeOperation = "copy";
    matte.fillStyle = "rgba(2,9,18,.59)";
    matte.fillRect(0, 0, 480, 270);
    matte.globalCompositeOperation = "destination-out";
    for (const { x, y, h } of targets) {
      matte.save();
      matte.translate(x / 2, (y - h * 0.45) / 2);
      matte.scale(h * 0.24 + 10, h * 0.43);
      const glow = matte.createRadialGradient(0, 0, 0.58, 0, 0, 1);
      glow.addColorStop(0, "#000");
      glow.addColorStop(1, "#0000");
      matte.fillStyle = glow;
      matte.fillRect(-1, -1, 2, 2);
      matte.restore();
    }
    c.drawImage(matte.canvas, 0, 0, 960, 540);
  }

  function outline(c, col, width) {
    c.strokeStyle = "#031018de";
    c.lineWidth = width + 3;
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }

  function route(c, { x, y, p }, u, v) {
    const dx = u - x,
      dy = v - y;
    if (Math.hypot(dx, dy) < 25) return;
    const midX = x + dx / 2 - dy * 0.18,
      midY = y + dy / 2 + dx * 0.18;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(midX, midY, u, v);
    outline(c, color(p), 4);
    c.save();
    c.translate(u, v);
    c.rotate(Math.atan2(v - midY, u - midX));
    c.beginPath();
    c.moveTo(3, 0);
    c.lineTo(-16, -9);
    c.lineTo(-11, 0);
    c.lineTo(-16, 9);
    c.closePath();
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = color(p);
    c.fill();
    c.restore();
  }

  function badge(c, s, { x, y, p, h, measured, slot }, occupied) {
    const col = color(p),
      radius = bound(h * 0.3, 24, 63);
    c.save();
    if (!measured) c.setLineDash([10, 6]);
    c.beginPath();
    c.ellipse(x, y, radius, radius * 0.27, 0, -0.48, Math.PI + 0.48);
    outline(c, col, 4);
    c.restore();

    const name = upper(s.names?.[slot]) || upper(p.team ? s.away : s.home);
    const jersey = (measured ? "" : "~") + p.n;
    c.font = "22px Sport, sans-serif";
    const w = 62 + Math.min(c.measureText(name).width, 155);
    const head = bound(y - h, 48, 430);
    let a, b;
    // Try a higher row or move sideways when multiple cutters converge.
    for (const [dx, dy] of [
      [0, 0],
      [0, -45],
      [-w, 0],
      [w, 0],
      [-w, -45],
      [w, -45],
      [0, -90],
    ]) {
      a = bound(x - w / 2 + dx, 12, 948 - w);
      b = bound(head - 68 + dy, 62, 380);
      if (
        !occupied.some(
          ([l, r, t]) => a < r + 6 && a + w > l - 6 && Math.abs(b - t) < 40,
        )
      )
        break;
    }
    occupied.push([a, a + w, b]);
    c.beginPath();
    c.moveTo(x, head);
    c.lineTo(bound(x, a + 12, a + w - 12), head < b ? b : b + 34);
    outline(c, col, 2);
    c.beginPath();
    c.arc(x, head, 4, 0, 7);
    c.fillStyle = col;
    c.fill();
    c.fillStyle = ink;
    c.fillRect(a, b, w, 34);
    c.fillStyle = col;
    c.fillRect(a, b, 44, 34);
    c.fillStyle = ink;
    c.textAlign = "center";
    c.fillText(jersey, a + 22, b + 25, 39);
    c.fillStyle = white;
    c.textAlign = "left";
    c.fillText(name, a + 53, b + 25, 155);
  }

  function ballTrail(c, s, ball) {
    c.save();
    let prev;
    for (let i = 15; i >= 0; i--) {
      const t = s.t - i * 0.04;
      if (t < s.start) continue;
      const q = mark(s, ball, t);
      if (q && prev && Math.hypot(prev.x - q.x, prev.y - q.y) < 95) {
        c.globalAlpha = 1 - i / 15;
        c.setLineDash(q.measured && prev.measured ? [] : [3, 4]);
        c.beginPath();
        c.moveTo(prev.x, prev.y);
        c.lineTo(q.x, q.y);
        outline(c, amber, 3);
      }
      prev = q;
    }
    if (prev) {
      c.globalAlpha = 1;
      c.setLineDash(prev.measured ? [] : [5, 4]);
      c.beginPath();
      c.arc(prev.x, prev.y, 13, 0, 7);
      outline(c, amber, 2);
    }
    c.restore();
  }

  function made(c, s, ball) {
    const hit = s.hit ?? s.end - 0.8,
      age = s.t - hit;
    if (!(s.points > 0) || age < 0 || age > 1.25) return;
    const q = mark(s, ball, hit);
    const [x, y] = s.hoop || [q?.x, q?.y];
    c.save();
    c.globalAlpha = Math.min(1, (1.25 - age) * 4);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      c.shadowColor = mint;
      c.shadowBlur = 15;
      c.strokeStyle = mint;
      c.lineWidth = 3;
      for (const r of [21, 33 + Math.min(1, age * 2) * 22]) {
        c.beginPath();
        c.ellipse(x, y, r, r * 0.33, 0, 0, 7);
        c.stroke();
      }
    }
    c.translate(
      bound((x ?? 815) + 42, 24, 860),
      bound((y ?? 145) - 33 - age * 15, 78, 370),
    );
    c.transform(1, 0, -0.16, 1, 0, 0);
    c.fillStyle = mint;
    c.fillRect(0, 0, 76, 47);
    c.fillStyle = ink;
    c.font = "43px Sport, sans-serif";
    c.fillText("+" + s.points, 15, 38, 54);
    c.restore();
  }

  function graphics(c, s) {
    c.fillStyle = "#061016ed";
    c.fillRect(18, 16, 330, 36);
    for (const [x, team, score, col] of [
      [18, s.home, s.homeScore, mint],
      [130, s.away, s.awayScore, amber],
    ]) {
      c.fillStyle = col;
      c.fillRect(x, 16, 3, 36);
      c.font = "bold 16px Arial";
      c.fillText(upper(team), x + 10, 40, 55);
      c.font = "25px Sport, sans-serif";
      c.fillStyle = white;
      c.fillText(score ?? "–", x + 70, 43, 38);
    }
    const n = Math.max(0, Math.round(s.clock * 10));
    const clock =
      n < 600
        ? (n / 10).toFixed(1)
        : Math.floor(n / 600) +
          ":" +
          String(Math.floor(n / 10) % 60).padStart(2, "0");
    c.font = "20px Sport, sans-serif";
    c.fillText(upper(s.period), 246, 41, 34);
    c.fillText(Number.isFinite(s.clock) ? clock : "–", 286, 41, 55);
    if (s.clock === 0) {
      c.fillStyle = amber;
      c.fillText("TIME UP", 362, 41, 80);
    }
    if (s.freeze) {
      c.fillStyle = ink;
      c.fillRect(765, 16, 177, 36);
      c.fillStyle = mint;
      c.fillRect(778, 27, 4, 14);
      c.fillRect(786, 27, 4, 14);
      c.font = "bold 15px Arial";
      c.fillText("TACTICAL PAUSE", 800, 40, 131);
    }

    const shade = c.createLinearGradient(0, 383, 0, 540);
    shade.addColorStop(0, "#06101600");
    shade.addColorStop(0.5, "#061016ed");
    shade.addColorStop(1, "#061016");
    c.fillStyle = shade;
    c.fillRect(0, 383, 960, 157);
    const col = color(s.players[s.focus[0]] || {});
    c.save();
    c.transform(1, 0, -0.14, 1, 30, 448);
    c.fillStyle = col;
    c.fillRect(0, 0, 52, 39);
    c.fillStyle = ink;
    c.font = "33px Sport, sans-serif";
    c.fillText(String(s.number).padStart(2, "0"), 9, 31, 34);
    c.fillStyle = white;
    c.font = "46px Sport, sans-serif";
    c.fillText(upper(s.title), 65, 36, 830);
    c.restore();
    c.fillStyle = white;
    c.font = "bold 21px Arial";
    c.fillText(s.caption || "", 89, 517, 843);
    c.fillStyle = "#354249";
    c.fillRect(24, 533, 912, 4);
    c.fillStyle = col;
    c.fillRect(
      24,
      533,
      912 * bound((s.t - s.start) / Math.max(0.001, s.end - s.start), 0, 1),
      4,
    );
  }

  window.drawDirectorFilm = (c, s) => {
    c.save();
    c.lineJoin = c.lineCap = "round";
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    const targets = [];
    for (const slot of new Set(s.focus)) {
      const p = s.players[slot],
        q = mark(s, p, s.t);
      if (q && p.team !== 2) targets.push({ ...q, slot });
    }
    spotlights(c, targets);
    const ball = s.players.find((p) => p.team === 2);
    if (s.trail && ball) ballTrail(c, s, ball);
    for (const [slot, x, y] of s.routes || []) {
      const q = mark(s, s.players[slot], s.t);
      if (q) route(c, q, x, y);
    }
    const occupied = [];
    for (const q of targets) badge(c, s, q, occupied);
    made(c, s, ball);
    if (!s.clean) graphics(c, s);
    c.restore();
  };
})();
