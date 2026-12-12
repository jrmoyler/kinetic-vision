import assert from "node:assert/strict";
import { Quaternion, Vector3, Bone } from "three";
import { aim, scaleOf, fitChain } from "./lift.mjs";

const pose = Array.from({ length: 17 }, () => [100, 140, 0.95]);
pose[5] = [90, 80, 0.95];
pose[6] = [110, 80, 0.95];
pose[7] = [75, 90, 0.95];
pose[9] = [60, 80, 0.95];
const scale = scaleOf(pose);
assert.ok(Math.abs(scale - 60 / 0.634) < 1e-6);
const bones = [new Bone(), new Bone()];
bones[1].position.set(0.102, -0.255, 0);
const length = bones[1].position.length();
for (const yaw of [0, 0.8, -1, Math.PI]) {
  const parent = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  bones.forEach((b) => b.quaternion.identity());
  fitChain(bones, 0, pose, [5, 7, 9], scale, parent, true);
  for (const b of bones) {
    assert.ok(Math.abs(b.quaternion.length() - 1) < 1e-6);
    assert.ok(b.quaternion.angleTo(new Quaternion()) <= 0.951);
  }
  assert.ok(bones[0].quaternion.angleTo(new Quaternion()) > 0.01);
  assert.equal(bones[1].position.length(), length);
}
const prior = bones[0].quaternion.clone();
assert.equal(
  aim(
    bones[0],
    new Vector3(0, -1, 0),
    pose[5],
    [5, 5, 0.1],
    scale,
    new Quaternion(),
    0.3,
  ),
  false,
);
assert.ok(bones[0].quaternion.equals(prior));
pose[5][2] = 0.3;
assert.equal(scaleOf(pose), null);
