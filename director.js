// All timestamps are on the source film clock. Only editorial fields persist.
(() => {
  const canvas = $("program"),
    c = ctx("program");
  const secondary = document.createElement("video");
  secondary.muted = secondary.playsInline = true;
  const buffer = () => {
    const element = document.createElement("canvas");
    element.width = 960;
    element.height = 540;
    return element.getContext("2d");
  };
  const left = buffer(),
    right = buffer();
  let current,
    held = false,
    previous = -1,
    recorder,
    timer;
  const status = (text) => ($("dStatus").textContent = text);
  const redraw = () => {
    last = "";
  };
  const fields = {
    mode: ["Layout", ["Map", "Half court", "Film", "Compare", "Final"]],
    motion: ["Paths", ["Show", "Hide"]],
    start: ["Start (s)", 0],
    title: ["Headline", 38],
    caption: ["Takeaway", 100],
    kicker: ["Series", 32],
    home: ["Home", 8],
    away: ["Away", 8],
    homeScore: ["Home score", 0],
    awayScore: ["Away score", 0],
    period: ["Period", 5],
    clock: ["Clock (s)", 0],
    rim: ["Basket", ["left", "right"]],
    phase: [
      "Phase",
      ["", "Possession", "Pass", "In flight", "Reception", "Score"],
    ],
    points: ["Award", ["0", "1", "2", "3"]],
    scoring: ["Scorer", ["Home", "Away"]],
    hit: ["Score at (s)", 0],
    zoom: ["Zoom", ["1", "1.25", "1.5", "2"]],
    other: ["Compare at (s)", 0],
    leftLabel: ["Left label", 22],
    rightLabel: ["Right label", 22],
    hold: ["Pause at (s)", 0],
    holdFor: ["Hold (s)", 0],
  };
  const optional = ["homeScore", "awayScore", "clock", "hold", "hit"];
  function make(start) {
    return {
      mode: "Map",
      motion: "Show",
      start,
      title: "Read the play",
      caption: "",
      kicker: "Film review",
      home: data.real ? "BAR" : "HOME",
      away: data.real ? "GCA" : "AWAY",
      period: "",
      clock: null,
      homeScore: null,
      awayScore: null,
      rim: "right",
      phase: "",
      focus: [],
      routes: [],
      trail: true,
      points: "0",
      scoring: "Home",
      hit: null,
      other: 0,
      leftLabel: "First look",
      rightLabel: "Second look",
      zoom: "1",
      hold: null,
      holdFor: 2,
    };
  }
  function validate(d) {
    if (d.director == null) return;
    const { cues, names } = d.director;
    const slot = (i) => Number.isInteger(i) && d.players[i]?.team < 2 && i >= 0;
    const point = (a) =>
      Array.isArray(a) &&
      a.length === 2 &&
      a.every((v, i) => Number.isFinite(v) && v >= 0 && v <= [960, 540][i]);
    if (
      !Array.isArray(cues) ||
      cues[0]?.start !== 0 ||
      cues.some((q, i) => i && q.start <= cues[i - 1].start) ||
      !Array.isArray(names) ||
      !names.every((n) => typeof n === "string" && n.length <= 24) ||
      cues.length > 500 ||
      !cues.every(
        (q) =>
          q &&
          Array.isArray(q.focus) &&
          q.focus.every(slot) &&
          Array.isArray(q.routes) &&
          q.routes.length <= 50 &&
          q.routes.every(
            (a) => Array.isArray(a) && slot(a[0]) && point(a.slice(1)),
          ) &&
          (!q.hoop || point(q.hoop)) &&
          (!q.center || point(q.center)) &&
          Object.entries(fields).every(([key, [, type]]) => {
            const value = q[key];
            if (Array.isArray(type)) return type.includes(value);
            if (type) return typeof value === "string" && value.length <= type;
            return (
              (optional.includes(key) && value === null) ||
              (Number.isFinite(value) && value >= 0)
            );
          }),
      )
    )
      throw Error("Invalid coaching cues");
  }
  function book() {
    if (!data.director) {
      const cues = [make(0)];
      if (data.real) {
        Object.assign(cues[0], {
          title: "Opening possession",
          caption: "Follow the first two runners across the centre circle.",
          focus: [0, 5],
          routes: [[0, 475, 310]],
          hold: 2,
        });
        cues.push({
          ...make(6),
          title: "Watch the spacing",
          focus: [3, 6],
          mode: "Film",
        });
        cues.push({
          ...make(12),
          title: "Compare the lanes",
          caption: "Same possession, two moments.",
          mode: "Compare",
          other: 0,
          focus: [0, 4],
          leftLabel: "Half court",
          rightLabel: "Opening run",
        });
      }
      data.director = { cues, names: ps().map(() => "") };
    }
    return data.director;
  }
  function active(t) {
    const { cues } = book();
    return cues.findLast((q) => q.start <= t) || cues[0];
  }
  function edit(fn, refresh = true) {
    snap();
    fn();
    book().cues.sort((a, b) => a.start - b.start);
    if (refresh) renderEditor();
    redraw();
  }
  function select(q) {
    v.pause();
    cancelHold();
    jump(q.start);
    current = q;
    renderEditor();
    redraw();
  }
  function renderEditor() {
    const { cues, names } = book();
    if (!cues.includes(current)) current = active(time());
    const q = current;
    const origin = $("dSlot").value;
    $("dChapters").replaceChildren(
      ...cues.map((item, i) => {
        const b = document.createElement("button");
        b.textContent = i + 1 + "  " + fmt(item.start) + "  " + item.title;
        b.classList.toggle("active", q === item);
        b.onclick = () => select(item);
        return b;
      }),
    );
    $("dFields").replaceChildren();
    for (const [key, [label, type]] of Object.entries(fields)) {
      const el = document.createElement("label");
      el.textContent = label;
      const menu = Array.isArray(type);
      const input = document.createElement(menu ? "select" : "input");
      input.id = "cue-" + key;
      if (menu) type.forEach((v) => input.add(new Option(v || "Unset", v)));
      else if (type) {
        input.maxLength = type;
        input.size = Math.min(type, 32);
      } else {
        input.type = "number";
        input.min = 0;
        input.step = "any";
      }
      input.value = q[key] ?? "";
      input.onfocus = () => {
        v.pause();
        cancelHold();
      };
      input.onchange = () => {
        let value = input.value;
        if (type === 0) {
          value =
            value === "" && optional.includes(key) ? null : Math.max(0, +value);
          if (["start", "hit", "hold", "other"].includes(key) && value !== null)
            value = Math.min(value, dur());
          if (
            key === "start" &&
            ((q === cues[0] && value !== 0) ||
              cues.some((a) => a !== q && Math.abs(a.start - value) < 0.001))
          ) {
            status(
              "Keep the opening cue at zero and give each cue a distinct start.",
            );
            input.value = q.start;
            return;
          }
          input.value = value ?? "";
        }
        edit(() => (q[key] = value), key === "start" || key === "title");
        if (key === "start") select(q);
      };
      el.append(input);
      $("dFields").append(el);
    }
    $("dSlot").replaceChildren();
    $("dRoster").replaceChildren();
    ps().forEach((p, i) => {
      if (p.team === 2) return;
      const label = document.createElement("label"),
        check = document.createElement("input"),
        name = document.createElement("input");
      const id = (p.team ? "A" : "H") + " #" + p.n;
      $("dSlot").add(new Option(id, i));
      check.type = "checkbox";
      check.checked = q.focus.includes(i);
      check.setAttribute("aria-label", "Spotlight " + id);
      check.onchange = () =>
        edit(() => {
          q.focus = check.checked
            ? [...q.focus, i]
            : q.focus.filter((j) => j !== i);
        }, false);
      name.type = "text";
      name.maxLength = 24;
      name.value = names[i] || "";
      name.placeholder = "Name";
      name.setAttribute("aria-label", "Name " + id);
      name.onchange = () => edit(() => (names[i] = name.value), false);
      label.append(check, id, name);
      $("dRoster").append(label);
    });
    if (origin) $("dSlot").value = origin;
    $("dDelete").disabled = cues[0] === q;
  }
  $("dAdd").onclick = () => {
    v.pause();
    const start = time(),
      { cues } = book();
    if (
      cues.length >= 500 ||
      cues.some((q) => Math.abs(q.start - start) < 0.001)
    )
      return status("Seek to a new time. Up to 500 cues per project.");
    const s = scene(start);
    edit(() =>
      cues.push(
        (current = {
          ...make(start),
          home: s.home,
          away: s.away,
          homeScore: s.homeScore,
          awayScore: s.awayScore,
          period: s.period,
          clock: s.clock ?? null,
          rim: s.rim,
          kicker: s.kicker,
        }),
      ),
    );
  };
  $("dDelete").onclick = () =>
    edit(() => book().cues.splice(book().cues.indexOf(current), 1));
  $("dClear").onclick = () =>
    edit(() => {
      current.routes = [];
      delete current.hoop;
      delete current.center;
    });
  $("dHit").onclick = () => edit(() => (current.hit = time()));
  $("dHold").onclick = () => edit(() => (current.hold = time()));
  $("dReset").onclick = () => edit(() => (current.hold = null));
  canvas.onclick = (e) => {
    if (
      ["Compare", "Final"].includes(current.mode) ||
      document.fullscreenElement
    )
      return;
    v.pause();
    const box = canvas.getBoundingClientRect();
    let x = ((e.clientX - box.left) * canvas.width) / box.width,
      y = ((e.clientY - box.top) * 540) / box.height;
    if (x > 960) return;
    const tool = $("dTool").value;
    if (
      tool === "Draw route" &&
      (!$("dSlot").value || current.routes.length >= 50)
    )
      return;
    edit(() => {
      const [a, b, scale] = crop(current);
      const target = [a + x / scale, b + y / scale];
      if (tool === "Place hoop") current.hoop = target;
      else if (tool === "Set zoom centre") {
        const [u, w, z] = crop(current);
        current.center = [u + x / z, w + y / z];
      } else {
        const i = +$("dSlot").value;
        current.routes.push([i, ...target]);
        if (!current.focus.includes(i)) current.focus.push(i);
      }
    });
  };
  function scene(t) {
    const { cues, names } = book(),
      q = active(t),
      number = cues.indexOf(q) + 1;
    const end = cues[number]?.start ?? dur(),
      hit = q.hit ?? Math.max(q.start, end - 0.8);
    const clock =
      q.clock === null ? null : Math.max(0, q.clock - (t - q.start));
    const s = {
      ...q,
      trail: q.motion === "Show",
      names,
      number,
      t,
      end,
      clock,
      hit,
      freeze: held,
      players: ps(),
      at,
      auto: data.auto,
      real: data.real,
      fps: data.fps,
      H: data.camera?.length ? Motion.cameraAt(data.camera, t)?.H : data.H,
    };
    const key = q.scoring === "Home" ? "homeScore" : "awayScore";
    if (t >= hit && s[key] !== null) s[key] += Number(q.points);
    return s;
  }
  function crop(q) {
    const z = Number(q.zoom),
      [x, y] = q.center || [480, 270];
    return [
      clamp(x - 480 / z, 0, 960 - 960 / z),
      clamp(y - 270 / z, 0, 540 - 540 / z),
      z,
    ];
  }
  function film(context, video, s) {
    context.fillStyle = "#080e14";
    context.fillRect(0, 0, 960, 540);
    if (video.readyState < 2) return;
    const [x, y, z] = crop(s),
      scale = Math.min(960 / video.videoWidth, 540 / video.videoHeight);
    const w = video.videoWidth * scale,
      h = video.videoHeight * scale;
    context.drawImage(
      video,
      ((960 - w) / 2 - x) * z,
      ((540 - h) / 2 - y) * z,
      w * z,
      h * z,
    );
    if (s.mode === "Final") return;
    const transform = ([a, b]) => [(a - x) * z, (b - y) * z];
    if (z !== 1) {
      s = {
        ...s,
        hoop: s.hoop && transform(s.hoop),
        routes: s.routes.map(([i, a, b]) => [i, ...transform([a, b])]),
        players: s.players.map((p) => ({
          ...p,
          f: p.f
            .filter((r) => Math.abs(r[0] - s.t) < 1.5)
            .map(([t, a, b, ...rest]) => [
              t,
              (a - x / 9.6) * z,
              (b - y / 5.4) * z,
              ...rest,
            ]),
          joints: p.joints
            ?.filter((r) => Math.abs(r[0] - s.t) < 0.2)
            .map(([t, j]) => [t, j.map((r) => r && [...transform(r), r[2]])]),
        })),
      };
    }
    drawDirectorFilm(context, s);
  }
  function cancelHold() {
    clearTimeout(timer);
    held = false;
    redraw();
  }
  function paint(t) {
    if (v.readyState < 2 || v.seeking) return;
    const q = active(t);
    if (current !== q) {
      current = q;
      renderEditor();
    }
    if (
      !v.paused &&
      q.hold !== null &&
      previous < q.hold &&
      t >= q.hold &&
      q.hold >= q.start &&
      t - previous < 0.4
    ) {
      held = true;
      v.pause();
      timer = setTimeout(
        () => {
          cancelHold();
          v.play().catch(() => {});
        },
        clamp(q.holdFor, 0, 30) * 1000,
      );
    }
    previous = t;
    const s = scene(t);
    const withMap = q.mode === "Map" || q.mode === "Half court";
    const size = withMap ? 1440 : 960;
    if (canvas.width !== size && !recorder) canvas.width = size;
    c.save();
    c.fillStyle = "#08141d";
    c.fillRect(0, 0, canvas.width, 540);
    const fit = Math.min(canvas.width / size, 1);
    c.translate((canvas.width - size * fit) / 2, 270 * (1 - fit));
    c.scale(fit, fit);
    film(left, v, { ...s, clean: q.mode === "Compare" });
    if (q.mode === "Compare") {
      const u = Math.min(
        s.other + t - s.start,
        Math.max(0, dur() - 1 / data.fps),
      );
      const other = scene(u);
      if (secondary.src !== v.currentSrc) secondary.src = v.currentSrc;
      const limit = v.paused ? 0.5 / data.fps : 0.12;
      if (
        secondary.readyState >= 1 &&
        !secondary.seeking &&
        Math.abs(secondary.currentTime - u) > limit
      )
        secondary.currentTime = u;
      secondary.playbackRate = v.playbackRate;
      if (v.paused || u >= dur() - 1 / data.fps) secondary.pause();
      else if (secondary.paused && secondary.readyState >= 2)
        secondary.play().catch(() => {});
      c.drawImage(left.canvas, 0, 84, 480, 270);
      if (secondary.readyState >= 2) {
        film(right, secondary, {
          ...scene(secondary.currentTime),
          mode: "Film",
          clean: true,
        });
        c.drawImage(right.canvas, 480, 84, 480, 270);
      }
      drawDirectorCompare(c, s, other);
    } else {
      secondary.pause();
      c.drawImage(left.canvas, 0, 0);
      if (q.mode === "Final") drawDirectorCard(c, s);
      if (withMap) {
        c.translate(960, 0);
        c.scale(480 / 640, 540 / 640);
        drawDirectorMap(c, s);
      }
    }
    // Segmented progress follows film time even through editorial holds.
    const cues = book().cues;
    for (let i = 0; i < cues.length; i++) {
      const x = (size * cues[i].start) / dur(),
        end = (size * (cues[i + 1]?.start ?? dur())) / dur();
      c.fillStyle = "#263842";
      c.fillRect(x, 537, Math.max(0, end - x - 3), 3);
      c.fillStyle = "#44ffbf";
      c.fillRect(
        x,
        537,
        Math.max(0, Math.min((size * t) / dur(), end - 3) - x),
        3,
      );
    }
    c.restore();
    $("dPlay").textContent = v.paused ? "Play" : "Pause";
    $("dFreeze").textContent = held ? "Resume" : "Tactical pause";
  }
  secondary.onloadeddata = secondary.onseeked = redraw;
  v.addEventListener("seeked", redraw);
  v.addEventListener("loadeddata", redraw);
  v.addEventListener("play", cancelHold);
  v.addEventListener("pause", redraw);
  v.addEventListener("seeking", () => {
    cancelHold();
    previous = time() - 0.001;
  });
  $("dPlay").onclick = toggle;
  $("dFreeze").onclick = () => {
    if (held) {
      cancelHold();
      toggle();
    } else {
      v.pause();
      held = true;
      redraw();
    }
  };
  function stop() {
    if (recorder?.state === "recording") recorder.stop();
  }
  v.addEventListener("ended", stop);
  v.addEventListener("emptied", stop);
  $("dRecord").onclick = () => {
    if (recorder) return stop();
    if (v.readyState < 2 || v.seeking)
      return status("Wait for a decoded frame before recording.");
    if (!canvas.captureStream || !window.MediaRecorder)
      return status("This browser cannot record canvas video.");
    const chunks = [];
    let stream;
    try {
      paint(time());
      // Keep one 16:9 raster throughout layout changes during capture.
      canvas.width = 960;
      stream = canvas.captureStream(30);
      if ($("dAudio").checked) {
        const source = v.captureStream?.();
        const audio = source?.getAudioTracks()[0];
        source?.getTracks().forEach(track => {
          if (track !== audio) track.stop();
        });
        if (!audio) {
          stream.getTracks().forEach(track => track.stop());
          redraw();
          return status("No audio track available. Uncheck Source audio for a silent recording.");
        }
        stream.addTrack(audio);
      }
      const audioLabel = stream.getAudioTracks().length ? "with source audio" : "without audio";
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType;
        stream.getTracks().forEach((t) => t.stop());
        recorder = null;
        $("dRecord").textContent = "Record video";
        redraw();
        $("dAudio").disabled = false;
        if (!chunks.length) return status("No frames recorded.");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
        link.download =
          "Kinetic-Review." + (mime.includes("mp4") ? "mp4" : "webm");
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        status("Replay saved "+audioLabel+". Check the file before sharing.");
      };
      recorder.start(1000);
      $("dRecord").textContent = "Stop and save";
      $("dAudio").disabled = true;
      status("Recording locally "+audioLabel+". Stop to download.");
      paint(time());
      v.play().catch(stop);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      recorder = null;
      status(
        "Recording unavailable. Try a desktop browser with canvas capture.",
      );
    }
  };
  window.kineticDirector = {
    paint,
    validate,
    refresh: renderEditor,
    view(i) {
      cancelHold();
      previous = time() - 0.001;
      if (i === 5) {
        current = active(time());
        renderEditor();
        status(
          data.real
            ? "Demo with extrapolated positions. Coaching cues are illustrative."
            : "Coach-authored cues. Check provisional IDs before presenting.",
        );
      } else {
        stop();
        secondary.pause();
        if (secondary.hasAttribute("src")) {
          secondary.removeAttribute("src");
          secondary.load();
        }
      }
    },
  };
})();
