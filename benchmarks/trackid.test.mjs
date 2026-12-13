import assert from "node:assert/strict";
import test from "node:test";
import { evaluate, production, replay } from "./trackid.mjs";

const frame = [6, 5, 4, 3, 2, 1].map(id => ({
  id, box: {x: id / 7, y: .5, w: .05, h: .2, lum: 100, score: 1}
}));
const clip = Array(40).fill(frame);

test("production retains static anonymous boxes and recovers the hidden slot", () => {
  const {base,gaps} = evaluate(production(), [clip]);
  assert.deepEqual(base, {sourceFrames:40, sampledBoxes:120, assigned:120, transitions:114, switches:0});
  for (const gap of gaps) assert.equal(gap.sameSlot, 6);
});

test("no ID leakage, stale slots or row-order dependence", () => {
  const trace = replay((tracks, boxes, t) => {
    assert.ok(boxes.every((b, i) => !("id" in b) && (!i || boxes[i-1].x < b.x)));
    boxes.forEach((b,i) => { tracks[i].prev = {...b,t}; });
  }, [frame, frame.toReversed(), frame], 2, 1, 1);
  assert.equal(trace[1].size, 5);
  assert.equal(trace[1].has(2), false);
  assert.deepEqual(trace[0], trace[2]);
});

test("switches and missed returns count separately", () => {
  const {base,gaps} = evaluate((tracks, boxes, t) => {
    if (boxes.length < 6) tracks.hidden = true;
    if (tracks.hidden) return;
    boxes.forEach((b,i) => { tracks[t ? i : 5-i].prev = {...b,t}; });
  }, [clip]);
  assert.equal(base.switches, 6);
  for (const gap of gaps) {
    assert.equal(gap.previouslyAssigned, 6);
    assert.equal(gap.returned, 0);
    assert.equal(gap.sameSlot, 0);
  }
});
