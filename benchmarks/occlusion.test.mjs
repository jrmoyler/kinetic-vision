import assert from "node:assert/strict";
import test from "node:test";
import { production } from "./trackid.mjs";
import { prolonged } from "./occlusion.mjs";

const box = (x, h = .2, score = 1) => ({x,y:.55,h,w:.05,lum:130,score});
const slot = () => ({team:0,f:[]});

test("strong distant detections can return after four seconds without filling missing rows", () => {
  const associate = production(), player = slot();
  associate([player], [box(.3,.08,.5)], 0, null);
  associate([player], [box(.3,.08,.85)], .1, null);
  for (let i=2; i<=41; i++) associate([player], [], i/10, null);
  associate([player], [box(.4,.08,.85)], 4.2, null);
  assert.deepEqual(player.f.map(row => row[0]), [.1,4.2]);
});

test("an extrapolated stale position does not steal a strong live match", () => {
  const associate = production(), stale = slot(), live = slot();
  associate([stale], [box(.5)], 0, null);
  associate([live], [box(.43)], 2, null);
  associate([stale,live], [box(.5)], 2.1, null);
  assert.equal(live.prev.t, 2.1);
  assert.equal(stale.prev.t, 0);
  associate([stale,live], [box(.28),box(.52)], 2.2, null);
  assert.equal(stale.prev.x, .28);
  assert.equal(live.prev.x, .52);
});

test("the paired mask removes the nearest neighbor without leaking labels", () => {
  const frame = [1,2,3].map(id => ({id,box:box(.2*id)}));
  let pairs = 0;
  const observe = (tracks, boxes, t) => {
    assert.ok(boxes.every(b => !("id" in b)));
    if (t >= .5 && t < 3) {
      assert.equal(boxes.length,1);
      pairs++;
    }
    boxes.forEach(b => { tracks[Math.round(b.x/.2)-1].prev={...b,t}; });
  };
  const result = prolonged(observe, [Array(70).fill(frame)], 25, true);
  assert.equal(pairs,75);
  assert.equal(result.sameSlot,3);
  assert.equal(result.reusedDuringGap,0);
});
