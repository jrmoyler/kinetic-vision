// Reuse the pinned Indoor loader and the same 10 Hz anonymous-box replay.
import { load, production, replay } from "./trackid.mjs";
import { pathToFileURL } from "node:url";

export function prolonged(associate, clips, steps, simultaneous = false) {
  const result = { steps, simultaneous, trials: 0, eligible: 0, returned: 0, sameSlot: 0, reusedDuringGap: 0 };
  for (const clip of clips) {
    const frames = clip.filter((_, i) => i % 2 === 0);
    const start = Math.floor((frames.length - steps) / 2);
    if (start < 1) continue;
    const end = start + steps;
    // The second hidden player is the nearest other box at the last
    // pre-gap sample. No labels are passed into production association.
    for (const {id, box} of frames[start - 1]) {
      const distance = b => Math.hypot((b.x - box.x) * 16 / 9, b.y - box.y);
      const neighbor = simultaneous ? frames[start - 1]
        .filter(row => row.id !== id)
        .sort((a, b) => distance(a.box) - distance(b.box))[0]?.id : undefined;
      const masked = frames.slice(0, end + 1).map((frame, i) =>
        i < start || i >= end ? frame : frame.filter(r => r.id !== id && r.id !== neighbor));
      const trace = replay(associate, masked);
      result.trials++;
      const before = trace[start - 1].get(id);
      if (before === undefined) continue;
      result.eligible++;
      if (trace.slice(start, end).some(m => [...m.values()].includes(before)))
        result.reusedDuringGap++;
      const after = trace[end].get(id);
      if (after === undefined) continue;
      result.returned++;
      if (before === after) result.sameSlot++;
    }
  }
  return result;
}

export function evaluateLong(associate, clips) {
  return [25, 40].flatMap(steps =>
    [false, true].map(pair => prolonged(associate, clips, steps, pair)));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw Error("Supply a TrackID3x3 checkout path");
  console.log(JSON.stringify(evaluateLong(production(), load(process.argv[2])), null, 2));
}
