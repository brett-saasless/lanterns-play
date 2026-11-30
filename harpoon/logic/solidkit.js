// The one collision kit. Every level's solid boxes are made here: the castle, the Rose Court, the maze, the keep,
// the trail and the dock all call the same two functions the same way (the owner, 2026-11-29: "we should have one
// codebase for collisions", and "future collision logic in the sea level and any other should use the castle/dock
// logic"). A new level extends THIS file; it never defines its own `aabb` or `footBox`, and it never forks or wraps
// these with a second signature. tests/solidkit.test.js fails if any other file under game/logic/ defines either name
// (caveconfig.js's older `aabb`, which takes minY and maxY, is allow-listed there by name until the cave is next touched).
//
// Both functions came here verbatim from where the castle kept them: `aabb` from courtmap.js and `footBox` from
// solids.js. Those two files re-export them, so every import that named them keeps working.
// Pure data and geometry: no DOM, no randomness.

/** Axis-aligned box in the shape cfg.boxes uses everywhere. */
export function aabb(minX, maxX, minZ, maxZ, maxY, kind, minY = 0) {
  return {
    kind,
    x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
    w: maxX - minX, d: maxZ - minZ, h: maxY - minY,
    minX, maxX, minY, maxY, minZ, maxZ,
  };
}

/** The AABB of a w x d footprint centred at (x, z) and turned yaw (three.js rotation.y), as a box. */
export function footBox(x, z, foot, yaw = 0, kind = 'prop', extra = {}) {
  if (foot.r) return { ...aabb(x - foot.r, x + foot.r, z - foot.r, z + foot.r, foot.h, kind), ...extra };
  const c = Math.abs(Math.cos(yaw)); const s = Math.abs(Math.sin(yaw));
  const hx = (c * foot.w + s * foot.d) / 2; const hz = (s * foot.w + c * foot.d) / 2;
  const dz = foot.dz || 0;
  const cx = x + Math.sin(yaw) * dz; const cz = z + Math.cos(yaw) * dz;
  return { ...aabb(cx - hx, cx + hx, cz - hz, cz + hz, foot.h, kind), ...extra };
}
