// Run with node --test benchmarks/map.test.mjs. Record the public renderer's
// canvas calls to test the actual wording without a platform-specific raster.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const window = {};
runInNewContext(
  readFileSync(new URL("../director-map.js", import.meta.url), "utf8"),
  { window },
);

function render(k, overrides = {}, sources = []) {
  const words = [],
    turns = [];
  const gradient = () => ({ addColorStop() {} });
  const c = new Proxy(
    {
      createRadialGradient: gradient,
      createLinearGradient: gradient,
      fillText: (value) => words.push(value),
      rotate: (a) => turns.push(a),
    },
    { get: (obj, prop) => obj[prop] ?? (() => {}) },
  );
  window.drawDirectorMap(c, {
    players: [{ team: 2, k, sources }],
    t: 1,
    start: 0,
    end: 2,
    real: true,
    fps: 25,
    focus: [],
    rim: "left",
    trail: true,
    ...overrides,
  });
  return { words, turns };
}

test("2D flight evidence alone never implies a court position or a make", () => {
  const { words } = render([], { phase: "Pass" }, [[1, "flight"]]);
  assert.ok(words.includes("FLIGHT CANDIDATE"));
  assert.ok(words.includes("CUE  /  PASS"));
  assert.ok(words.includes("—"));
  assert.ok(!words.some((w) => w.endsWith(" m")));
  assert.ok(render([], {}, [[0.5, "flight"]]).words.includes("NO FLOOR FIX"));
});

test("planar metres use selected hoop, ignore height and label estimates", () => {
  const sample = [[1, 15, 25, 18, 0]];
  const { words } = render(sample, { t: 1.015 });
  assert.ok(words.includes("3.0 m"));
  assert.ok(words.includes("EXTRAPOLATED"));
  assert.ok(render(sample, { rim: "right" }).words.includes("22.6 m"));
  assert.ok(render([[1, 15, 25, 0, 1]]).words.includes("DETECTED"));
  assert.ok(render([[1, 15, 25]], { auto: true }).words.includes("PROJECTED"));
});

test("interpolate short gaps only, preserve missing data on either end", () => {
  const { words } = render([
    [0.9, 10, 25],
    [1.1, 20, 25],
  ]);
  assert.ok(words.includes("INTERPOLATED"));
  assert.ok(words.includes("3.0 m"));
  for (const k of [
    [
      [0.65, 10, 25],
      [1.35, 20, 25],
    ],
    [[0.8, 10, 25]],
    [[1.2, 20, 25]],
  ]) {
    assert.ok(render(k).words.includes("NO FLOOR FIX"));
  }
});

test("only project film routes through a valid on-court calibration", () => {
  const scene = {
    players: [{ team: 0, n: "13", k: [[1, 7, 25]] }],
    focus: [0],
    routes: [[0, 480, 270]],
  };
  assert.equal(render([], scene).turns.length, 0);
  const H = [94, 0, 0, 0, 50, 0, 0, 0];
  const { turns, words } = render([], { ...scene, H });
  assert.ok(words.includes("13"));
  assert.deepEqual(turns, [0]);
  assert.equal(
    render([], { ...scene, H: [94, 0, 0, 0, 50, 0, -2, 0] }).turns.length,
    0,
  );
});

test("do not bridge a film-only flight between nearby floor projections", () => {
  const { words } = render(
    [
      [0.9, 10, 25],
      [1.1, 20, 25],
    ],
    { auto: true },
    [
      [0.95, "detector"],
      [1, "flight"],
    ],
  );
  assert.ok(words.includes("FLIGHT CANDIDATE"));
  assert.ok(words.includes("—"));
});
