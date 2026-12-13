// Broadcast tactics overlay. All geometry is in court feet until the draw pass.
(() => {
  const colors = ["#44ffbf", "#ffb54c", "#ff8059"];
  const white = "#f0f8fb",
    muted = "#a1bac5",
    dark = "#08141d";
  const hoop = (side) => (side === "left" ? 5 : 89); // Same centres as the Skycam renderer.
  const distance = (p, side) => Math.hypot(p.x - hoop(side), p.y - 25) * 0.3048;
  const valid = (row) =>
    row && Number.isFinite(row[1]) && Number.isFinite(row[2]);
  const gap = 0.45;
  function firstAt(rows, t) {
    let lo = 0,
      hi = rows.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (rows[m][0] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  // Flight detector output is image-only and cannot bridge floor samples.
  function hasFlight(rows, start, end) {
    if (!rows?.length) return false;
    for (
      let i = firstAt(rows, start);
      i < rows.length && rows[i][0] <= end;
      i++
    ) {
      if (rows[i][1] === "flight") return true;
    }
    return false;
  }

  // Preserve isDetected (column 5) from SkillCorner. Direct taps, detector
  // projections, interpolations and extrapolations have different provenance.
  function sample({ k: rows, sources }, t, scene) {
    const i = firstAt(rows, t),
      next = rows[i],
      prev = rows[i - 1];
    // Match the film overlay when the playback clock is between frame ticks.
    const near = !prev || (next && next[0] - t < t - prev[0]) ? next : prev;
    const tolerance = 0.5 / (scene.fps || (scene.real ? 25 : 30));
    if (valid(near) && Math.abs(near[0] - t) <= tolerance) {
      const state =
        near[4] === 0
          ? "EXTRAPOLATED"
          : near[4] === 1
            ? "DETECTED"
            : scene.auto
              ? "PROJECTED"
              : "MARKED";
      return { x: near[1], y: near[2], state, estimated: near[4] === 0 };
    }
    if (!valid(prev) || !valid(next) || next[0] - prev[0] > gap) return null;
    if (hasFlight(sources, prev[0], next[0])) return null;
    const f = (t - prev[0]) / (next[0] - prev[0]);
    return {
      x: prev[1] + f * (next[1] - prev[1]),
      y: prev[2] + f * (next[2] - prev[2]),
      state: prev[4] === 0 || next[4] === 0 ? "EXTRAPOLATED" : "INTERPOLATED",
      estimated: true,
    };
  }

  // Limit history to the cue. A cut, a missing stretch or a seek must never
  // generate a continuous line between unrelated timestamps.
  function history(player, scene, since) {
    const { k: rows, sources } = player;
    const lines = [];
    let last;
    for (
      let i = firstAt(rows, since);
      i < rows.length && rows[i][0] <= scene.t;
      i++
    ) {
      const r = rows[i];
      if (!valid(r)) {
        last = undefined;
        continue;
      }
      if (!last || r[0] - last[0] > gap || hasFlight(sources, last[0], r[0]))
        lines.push([]);
      lines.at(-1).push({ t: r[0], x: r[1], y: r[2], estimated: r[4] === 0 });
      last = r;
    }
    const head = sample(player, scene.t, scene);
    if (head && (!last || last[0] < scene.t)) {
      if (
        !last ||
        scene.t - last[0] > gap ||
        hasFlight(sources, last[0], scene.t)
      )
        lines.push([]);
      lines.at(-1).push({ ...head, t: scene.t });
    }
    return lines;
  }

  function path(c, points, color, width = 1.5, dash = []) {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }
  function circle(c, x, y, r, fill, stroke, width = 2) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function text(
    c,
    value,
    x,
    y,
    size,
    color,
    align = "left",
    max = 580,
    face = "bold sans-serif",
  ) {
    const [style, family] = face.split(" ");
    c.font = style + " " + size + "px " + family;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(String(value), x, y, max);
  }
  function glow(c, x, y, radius, color) {
    const light = c.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color + "72");
    light.addColorStop(1, color + "00");
    circle(c, x, y, radius, light);
  }

  function floor(c, rim) {
    const ink = "#7797a7",
      tau = 2 * Math.PI;
    c.fillStyle = "#102533";
    c.fillRect(0, 0, 94, 50);
    c.fillStyle = "#2c4755";
    for (let x = 1; x < 94; x += 2)
      for (let y = 1; y < 50; y += 2) c.fillRect(x, y, 0.17, 0.17);
    c.lineWidth = 0.2;
    c.strokeStyle = ink;
    c.strokeRect(0, 0, 94, 50);
    path(
      c,
      [
        [47, 0],
        [47, 50],
      ],
      ink,
      0.16,
    );
    for (const r of [2, 6]) circle(c, 47, 25, r, null, ink, 0.14);
    for (const side of ["left", "right"]) {
      c.save();
      if (side === "right") {
        c.translate(94, 0);
        c.scale(-1, 1);
      }
      const active = side === rim;
      c.fillStyle = active ? "#25515c" : "#1c3747";
      c.fillRect(0, 17, 19, 16);
      c.strokeStyle = ink;
      c.lineWidth = 0.18;
      c.strokeRect(0, 17, 19, 16);
      const arc = (x, r, a, b) => {
        c.beginPath();
        c.arc(x, 25, r, a, b);
        c.stroke();
      };
      arc(19, 6, -tau / 4, tau / 4);
      c.setLineDash([0.8, 0.7]);
      arc(19, 6, tau / 4, (3 * tau) / 4);
      c.setLineDash([]);
      const a = Math.asin(22 / 23.75);
      arc(5, 23.75, -a, a);
      for (const y of [3, 47])
        path(
          c,
          [
            [0, y],
            [5 + 23.75 * Math.cos(a), y],
          ],
          ink,
          0.18,
        );
      arc(5, 4, -tau / 4, tau / 4);
      path(
        c,
        [
          [4, 22],
          [4, 28],
        ],
        white,
        0.35,
      );
      circle(c, 5, 25, 0.8, active ? white : null, white, 0.25);
      c.restore();
    }
  }

  function route(c, { H }, [slot, u, v], marker) {
    if (!marker || !H) return;
    const a = u / 960,
      b = v / 540,
      w = H[6] * a + H[7] * b + 1;
    const x = (H[0] * a + H[1] * b + H[2]) / w,
      y = (H[3] * a + H[4] * b + H[5]) / w;
    if (!(x >= 0 && x <= 94 && y >= 0 && y <= 50)) return;
    const dx = x - marker.x,
      dy = y - marker.y;
    if (Math.hypot(dx, dy) < 4) return;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx));
    const color = colors[marker.team];
    path(
      c,
      [
        [-Math.hypot(dx, dy), 0],
        [-0.5, 0],
      ],
      color,
      0.45,
      [1, 0.7],
    );
    path(
      c,
      [
        [-1.5, -0.9],
        [0, 0],
        [-1.5, 0.9],
      ],
      color,
      0.48,
    );
    c.restore();
  }

  function tactics(c, scene, top) {
    const scale = 580 / 94;
    c.save();
    c.translate(30, top);
    c.scale(scale, scale);
    const half = scene.mode === "Half court";
    if (half) {
      c.beginPath();
      c.rect(23.5, 0, 47, 50);
      c.clip();
      c.translate(scene.rim === "right" ? -23.5 : 23.5, 0);
    }
    floor(c, scene.rim);
    const markers = scene.players.map((p, i) => {
      const pos = sample(p, scene.t, scene);
      if (!pos) return null;
      const focus = scene.focus.includes(i);
      const color = colors[p.team];
      if (scene.trail) {
        for (const line of history(
          p,
          scene,
          Math.max(scene.start, scene.t - 1.5),
        )) {
          const points = line.map((q) => [q.x, q.y]);
          const prominent = focus || p.team === 2;
          path(
            c,
            points,
            color + (prominent ? "cd" : "5c"),
            prominent ? 0.5 : 0.27,
            line.some((q) => q.estimated) ? [0.9, 0.6] : [],
          );
        }
      }
      return { ...pos, focus, color, team: p.team, n: p.n };
    });
    for (const r of scene.routes || []) route(c, scene, r, markers[r[0]]);
    const ball = markers.find((p) => p?.team === 2);
    if (ball)
      path(
        c,
        [
          [ball.x, ball.y],
          [hoop(scene.rim), 25],
        ],
        "#f1fbff99",
        0.22,
        [0.7, 0.7],
      );
    const active = markers
      .filter(Boolean)
      .sort(
        (a, b) => (a.team === 2 ? 2 : +a.focus) - (b.team === 2 ? 2 : +b.focus),
      );
    for (const { x, y, focus, color, team, estimated, n } of active) {
      const orb = team === 2,
        r = orb ? 1.18 : focus ? 2.38 : 1.88;
      if (focus || orb) glow(c, x, y, focus ? 7 : 4, color);
      if (focus) circle(c, x, y, r + 0.56, null, color, 0.18);
      circle(c, x, y, r + 0.18, dark);
      circle(c, x, y, r, estimated ? dark : color, color, 0.28);
      if (!orb)
        text(
          c,
          n,
          x,
          y + 0.08,
          focus ? 3.05 : 2.55,
          estimated ? color : dark,
          "center",
          r * 1.56,
          "normal Sport",
        );
    }
    if (!active.length) {
      if (half) c.translate(scene.rim === "right" ? 23.5 : -23.5, 0);
      c.fillStyle = dark + "ed";
      c.fillRect(12, 19, 70, 12);
      text(
        c,
        "NO COURT SAMPLES",
        47,
        23.3,
        3.1,
        white,
        "center",
        66,
        "normal Sport",
      );
      text(
        c,
        "Calibrate and scan, or mark positions in Studio.",
        47,
        27.5,
        2.2,
        muted,
        "center",
        66,
      );
    }
    c.restore();
    return ball;
  }

  function chart(c, scene, ball, top) {
    const p = scene.players.find((p) => p.team === 2);
    const start = Math.min(scene.t, Math.max(scene.start, scene.t - 10));
    const end = Math.max(
      start + 0.1,
      Math.max(scene.t, Math.min(scene.end, start + 10)),
    );
    const lines = p ? history(p, scene, start) : [];
    const color = colors[0];
    const inFlight = hasFlight(p?.sources, scene.t - 0.08, scene.t + 0.08);
    const status =
      ball?.state || (inFlight ? "FLIGHT CANDIDATE" : "NO FLOOR FIX");
    text(c, "BALL TO RIM", 30, top, 24, white, "left", 200, "normal Sport");
    text(
      c,
      "PLANAR ESTIMATE  /  " + scene.rim.toUpperCase() + " RIM",
      610,
      top,
      16,
      muted,
      "right",
      366,
      "bold monospace",
    );
    text(
      c,
      ball ? distance(ball, scene.rim).toFixed(1) + " m" : "—",
      30,
      top + 60,
      60,
      white,
      "left",
      170,
      "normal Sport",
    );
    text(
      c,
      status,
      30,
      top + 106,
      16,
      ball || inFlight ? color : muted,
      "left",
      185,
    );
    const peak = lines.reduce(
      (max, line) =>
        line.reduce((m, q) => Math.max(m, distance(q, scene.rim)), max),
      5,
    );
    const ceiling = Math.ceil(peak / 5) * 5;
    const X = (t) => 260 + ((t - start) / (end - start)) * 350;
    const Y = (d) => top + 103 - (72 * d) / ceiling;
    for (let i = 0; i <= 3; i++) {
      const y = Y((ceiling * i) / 3);
      path(
        c,
        [
          [260, y],
          [610, y],
        ],
        "#476170",
        1,
        [3, 5],
      );
      if (i !== 1 && i !== 2)
        text(c, i ? ceiling + "m" : "0", 250, y, 15, muted, "right", 43);
    }
    const shade = c.createLinearGradient(0, Y(ceiling), 0, Y(0));
    shade.addColorStop(0, "#44ffbf55");
    shade.addColorStop(1, "#44ffbf00");
    for (const line of lines) {
      const pts = line.map((q) => [X(q.t), Y(distance(q, scene.rim))]);
      path(c, pts, color, 2.5, line.some((q) => q.estimated) ? [6, 4] : []);
      c.lineTo(pts.at(-1)[0], Y(0));
      c.lineTo(pts[0][0], Y(0));
      c.fillStyle = shade;
      c.fill();
      if (pts.length === 1) circle(c, ...pts[0], 3, color);
    }
    const cursor = X(scene.t);
    path(
      c,
      [
        [cursor, Y(ceiling)],
        [cursor, Y(0)],
      ],
      "#d7f8ff77",
      1.5,
    );
    if (ball) {
      const y = Y(distance(ball, scene.rim));
      glow(c, cursor, y, 19, color);
      circle(c, cursor, y, 4.5, ball.estimated ? dark : white, color);
    }
    text(c, start.toFixed(1) + "s", 260, top + 125, 15, muted);
    text(c, end.toFixed(1) + "s", 610, top + 125, 15, muted, "right");
  }

  window.drawDirectorMap = function (c, scene) {
    c.save();
    const aspect = scene.mapAspect || 480 / 540;
    c.scale(1, aspect);
    c.beginPath();
    c.rect(0, 0, 640, 640 / aspect);
    c.clip();
    const h = 640 / aspect;
    c.fillStyle = dark;
    c.fillRect(0, 0, 640, h);
    c.lineCap = c.lineJoin = "round";
    for (let i = 0; i < 3; i++)
      path(
        c,
        [
          [32 + i * 13, 53],
          [42 + i * 13, 29],
        ],
        [colors[0], "#2eb697", "#177864"][i],
        8,
      );
    text(c, "TACTICAL MAP", 88, 41, 35, white, "left", 236, "italic Sport");
    const seconds = Math.max(
      0,
      Math.round((Number.isFinite(scene.clock) ? scene.clock : scene.t) * 10) /
        10,
    );
    const clock =
      seconds < 60
        ? seconds.toFixed(1)
        : Math.floor(seconds / 60) +
          ":" +
          String(Math.floor(seconds % 60)).padStart(2, "0");
    text(
      c,
      scene.freeze
        ? "PAUSED"
        : Number.isFinite(scene.clock)
          ? scene.period || "GAME"
          : "FILM",
      475,
      42,
      20,
      colors[0],
      "right",
      131,
    );
    text(c, clock, 610, 41, 34, white, "right", 118, "bold monospace");
    path(
      c,
      [
        [30, 76],
        [610, 76],
      ],
      "#314753",
    );
    [scene.home || "HOME", scene.away || "AWAY", "BALL"].forEach((name, i) => {
      const x = [36, 263, 527][i];
      circle(c, x, 101, 6, colors[i]);
      text(
        c,
        String(name).toUpperCase(),
        x + 15,
        102,
        18,
        colors[i],
        "left",
        i === 2 ? 72 : 187,
      );
    });
    const top = 121 + (h - 640) * 0.42;
    const ball = tactics(c, scene, top);
    const keyY = top + 339;
    circle(c, 37, keyY, 7, white);
    text(
      c,
      scene.auto ? "DETECTOR PROJECTION" : "SAMPLED / MARKED",
      55,
      keyY,
      16,
      white,
      "left",
      221,
    );
    circle(c, 305, keyY, 7, dark, muted);
    text(c, "INTERPOLATED / EXTRAPOLATED", 321, keyY, 16, muted, "left", 290);
    if (scene.phase && h >= 685) {
      text(
        c,
        "CUE  /  " + String(scene.phase).toUpperCase(),
        30,
        h - 185,
        17,
        colors[0],
        "left",
        565,
      );
    }
    path(
      c,
      [
        [30, h - 163],
        [610, h - 163],
      ],
      "#314753",
    );
    chart(c, scene, ball, h - 143);
    c.restore();
  };
})();
