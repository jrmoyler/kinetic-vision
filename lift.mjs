import { Quaternion, Vector3 } from "three";

const down = new Vector3(0, -1, 0);
const visible = (q) =>
  q?.[2] >= 0.55 && q[0] >= 0 && q[0] < 960 && q[1] >= 0 && q[1] < 540;

// Weak perspective. Estimate pixel scale from the trunk, then recover the
// missing image-normal component using a fixed-length segment constraint.
// Resolve depth ambiguity against the existing gait/hinge pose.
export function scaleOf(pose) {
  if (![5, 6, 11, 12].every((i) => visible(pose?.[i]))) return null;
  const span = (axis) =>
    (pose[5][axis] + pose[6][axis] - pose[11][axis] - pose[12][axis]) / 2;
  const trunk = Math.hypot(span(0), span(1));
  return trunk >= 12 ? trunk / 0.634 : null;
}

export function aim(bone, rest, start, end, scale, parent, length) {
  if (!scale || !visible(start) || !visible(end)) return false;
  const x = end[0] - start[0],
    y = start[1] - end[1];
  const projected = Math.hypot(x, y),
    expected = scale * length;
  if (projected < 3 || projected > expected * 1.65) return false;
  const prior = rest
    .clone()
    .applyQuaternion(bone.quaternion)
    .applyQuaternion(parent);
  const divisor = Math.max(projected, expected);
  const depth = Math.sqrt(Math.max(0, 1 - (projected / divisor) ** 2));
  const target = new Vector3(
    x / divisor,
    y / divisor,
    prior.z < 0 ? -depth : depth,
  );
  target.applyQuaternion(parent.clone().invert());
  const current = rest.clone().applyQuaternion(bone.quaternion);
  const delta = new Quaternion().setFromUnitVectors(current, target);
  const confidence = Math.min(start[2], end[2]);
  const weight = Math.min(
    0.86,
    (confidence - 0.5) * 2,
    0.95 / Math.max(0.001, delta.angleTo(new Quaternion())),
  );
  bone.quaternion.premultiply(new Quaternion().slerp(delta, weight));
  return true;
}

export function fitChain(bones, i, pose, ids, scale, parent, arm) {
  const [a, b, c] = ids.map((id) => pose?.[id]);
  const rest = bones[i + 1].position.clone().normalize();
  if (!aim(bones[i], rest, a, b, scale, parent, bones[i + 1].position.length()))
    return;
  const joint = parent.clone().multiply(bones[i].quaternion);
  const lower = arm ? down : bones[i + 2].position.clone().normalize();
  aim(bones[i + 1], lower, b, c, scale, joint, arm ? 0.265 : 0.36);
}

// Map court XYZ (height last) into Three's Y-up coordinates.
export function worldPoint(q) {
  return new Vector3(q[0], q[2], q[1]);
}
export function pointBone(bone, rest, parent, a, b) {
  if (!a || !b) return;
  const direction = b.clone().sub(a);
  if (direction.length() < 0.1) return;
  direction.normalize().applyQuaternion(parent.clone().invert());
  const current = rest.clone().normalize().applyQuaternion(bone.quaternion);
  bone.quaternion.premultiply(
    new Quaternion().setFromUnitVectors(current, direction),
  );
}
export function pairedChain(bones, i, points, ids, parent, arm) {
  const [a, b, c] = ids.map((j) => points[j]);
  pointBone(bones[i], bones[i + 1].position, parent, a, b);
  pointBone(
    bones[i + 1],
    arm ? down : bones[i + 2].position,
    parent.clone().multiply(bones[i].quaternion),
    b,
    c,
  );
}
