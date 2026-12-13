// Canvas overlays for the comparison and closing frames of a Director reel.
(() => {
  const mint = "#44ffbf",
    amber = "#ffb54c",
    dark = "#071117",
    white = "#f7fbfa";
  const upper = (v) =>
    String(v ?? "")
      .trim()
      .toUpperCase();

  function header(c, s, label) {
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    c.save();
    c.transform(1, 0, -0.32, 1, 39, 29);
    for (let i = 0; i < 3; i++) {
      c.globalAlpha = 1 - i * 0.25;
      c.fillStyle = mint;
      c.fillRect(i * 11, 0, 7, 21);
    }
    c.restore();
    c.font = "bold 18px Arial";
    c.fillStyle = white;
    c.fillText(upper(s.kicker) || "KINETIC VISION", 81, 46, 610);
    c.textAlign = "right";
    c.font = "bold 15px monospace";
    c.fillStyle = "#b3c6ce";
    c.fillText(label, 927, 45, 205);
    c.textAlign = "left";
  }

  function progress(c, s) {
    const f = (s.t - s.start) / (s.end - s.start);
    if (!Number.isFinite(f)) return;
    c.fillStyle = "#354249";
    c.fillRect(32, 528, 896, 4);
    c.fillStyle = mint;
    c.fillRect(32, 528, 896 * Math.min(1, Math.max(0, f)), 4);
  }

  window.drawDirectorCard = (c, s) => {
    c.save();
    const shade = c.createLinearGradient(0, 0, 0, 540);
    shade.addColorStop(0, "#050c13dc");
    shade.addColorStop(0.24, "#050c1346");
    shade.addColorStop(0.63, "#050c13e5");
    shade.addColorStop(1, dark);
    c.fillStyle = shade;
    c.fillRect(0, 0, 960, 540);
    header(c, s, "FINAL SCORE");
    c.fillStyle = white;
    c.font = "bold 18px Arial";
    c.fillText(
      ["FINAL", upper(s.period)].filter(Boolean).join("   /   "),
      38,
      230,
      400,
    );

    const scores = [
      [s.home, s.homeScore],
      [s.away, s.awayScore],
    ];
    scores.sort((a, b) => Number(b[1]) - Number(a[1]));
    c.font = "84px Sport, sans-serif";
    const teamWidth = Math.min(
      620,
      Math.max(
        240,
        ...scores.map(([name]) => c.measureText(upper(name)).width),
      ),
    );
    const edge = 36 + teamWidth + 177;
    c.fillStyle = "#a2b7c269";
    c.fillRect(36, 340, edge - 36, 2);
    scores.forEach(([team, score], i) => {
      c.fillStyle = !i && Number(score) > Number(scores[1][1]) ? mint : white;
      const y = 322 + i * 94;
      c.textAlign = "left";
      c.fillText(upper(team), 36, y, teamWidth);
      c.textAlign = "right";
      c.fillText(score ?? "–", edge, y, 145);
    });
    c.textAlign = "left";
    c.font = "bold 23px Arial";
    c.fillStyle = white;
    c.fillText(s.subtitle || s.caption || "", 38, 484, 881);
    progress(c, s);
    c.restore();
  };

  // The caller paints each film frame into a 480 x 270 viewport at y=84.
  window.drawDirectorCompare = (c, s, other) => {
    c.save();
    c.fillStyle = dark;
    c.fillRect(0, 0, 960, 84);
    c.fillRect(0, 354, 960, 186);
    c.fillRect(478, 84, 4, 270);
    header(c, s, "SIDE BY SIDE");
    const gradient = c.createLinearGradient(0, 292, 0, 354);
    gradient.addColorStop(0, "#07111700");
    gradient.addColorStop(0.42, "#071117c9");
    gradient.addColorStop(1, "#071117ef");
    c.fillStyle = gradient;
    c.fillRect(0, 292, 960, 62);
    for (const [x, color, label] of [
      [0, amber, s.leftLabel || s.home],
      [480, mint, s.rightLabel || other?.title || s.away],
    ]) {
      c.fillStyle = color;
      c.fillRect(x + 24, 315, 4, 23);
      c.font = "italic 26px Sport, sans-serif";
      c.fillText(upper(label), x + 37, 336, 418);
    }

    c.fillStyle = white;
    c.font = "italic 61px Sport, sans-serif";
    c.fillText(upper(s.title), 30, 419, 892);
    c.font = "bold 22px Arial";
    const lines = [""];
    for (const word of String(s.caption || "").split(/\s+/)) {
      const next = (lines.at(-1) + " " + word).trim();
      if (lines.length === 1 && lines[0] && c.measureText(next).width > 886)
        lines.push(word);
      else lines[lines.length - 1] = next;
    }
    lines.forEach((line, i) => c.fillText(line, 34, 463 + 30 * i, 892));
    progress(c, s);
    c.restore();
  };
})();
