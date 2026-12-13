// Run the shipped association logic with anonymous oracle boxes, without a DOM.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createContext, runInContext } from "node:vm";

export function production() {
  const ctx = createContext({
    initArena: () => new Promise(() => {}),
    document: { createElement: () => ({}) },
    $: () => ({}),
  });
  for (const name of ["dist/motion.min.js", "auto.js"]) {
    runInContext(readFileSync(new URL("../" + name, import.meta.url), "utf8"), ctx, {filename: name});
  }
  return ctx.associate;
}

export function load(root) {
  const folder = join(root, "ground_truth", "Indoor", "MOT");
  const hash = createHash("sha256");
  const clips = readdirSync(folder).filter(n => n.endsWith(".txt")).sort().map(name => {
    const raw = readFileSync(join(folder, name), "utf8").replaceAll("\r\n", "\n");
    hash.update(name + "\0" + raw);
    const frames = [];
    for (const row of raw.trim().split("\n")) {
      const [frame, id, left, top, width, height] = row.split(",").map(Number);
      (frames[frame - 1] ??= []).push({
        id, box: {
          x: (left + width / 2) / 1280, y: (top + height) / 720,
          w: width / 1280, h: height / 720, score: 1, lum: 100,
        }
      });
    }
    return frames;
  });
  if (hash.digest("hex") !== "797c892f003e7d68db1473217d0aa5d612265e113cbf425cd7b02e3fe18c7863")
    throw Error("Expected TrackID3x3 Indoor MOT at 9822a3d. See benchmarks/trackid.md.");
  return clips;
}

function key({x, y, w, h}) { return [x, y, w, h].join(","); }

export function replay(associate, frames, hiddenId, start, length) {
  const tracks = Array.from({length: 6}, () => ({f: [], team: 0}));
  return frames.map((frame, i) => {
    const t = i / 10;
    const visible = frame.filter(({id}) => !(id === hiddenId && i >= start && i < start + length));
    const ids = new Map(visible.map(({id, box}) => [key(box), id]));
    if (ids.size !== visible.length) throw Error("Ambiguous box");
    // Discard source row order, which encodes identity. No jersey or team hints.
    const boxes = visible.map(({box}) => ({...box})).sort((a,b) => a.x-b.x || a.y-b.y || a.w-b.w || a.h-b.h);
    associate(tracks, boxes, t, null);
    const slots = new Map();
    tracks.forEach(({prev}, slot) => {
      if (prev?.t !== t) return;
      const id = ids.get(key(prev));
      if (id === undefined || slots.has(id)) throw Error("Invalid association");
      slots.set(id, slot);
    });
    return slots;
  });
}

export function evaluate(associate, clips) {
  const base = {sourceFrames: 0, sampledBoxes: 0, assigned: 0, transitions: 0, switches: 0};
  const gaps = [5, 12].map(steps => ({steps, trials: 0, previouslyAssigned: 0, returned: 0, sameSlot: 0}));
  for (const clip of clips) {
    base.sourceFrames += clip.length;
    const frames = clip.filter((_, i) => i % 2 === 0);
    const last = new Map();
    replay(associate, frames).forEach((slots,i) => {
      base.sampledBoxes += frames[i].length;
      base.assigned += slots.size;
      for (const [id, slot] of slots) {
        if (last.has(id)) {
          base.transitions++;
          if (last.get(id) !== slot) base.switches++;
        }
        last.set(id, slot);
      }
    });
    for (const gap of gaps) {
      const start = Math.floor((frames.length - gap.steps) / 2);
      if (start < 1) continue;
      for (const {id} of frames[0]) {
        gap.trials++;
        const trace = replay(associate, frames.slice(0, start + gap.steps + 1), id, start, gap.steps);
        const before = trace[start-1].get(id), after = trace.at(-1).get(id);
        if (before === undefined) continue;
        gap.previouslyAssigned++;
        if (after === undefined) continue;
        gap.returned++;
        if (after === before) gap.sameSlot++;
      }
    }
  }
  return {clips: clips.length, base, gaps};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw Error("Supply a TrackID3x3 checkout path");
  console.log(JSON.stringify(evaluate(production(), load(process.argv[2])), null, 2));
}
