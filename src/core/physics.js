import RAPIER from '@dimforge/rapier3d-compat';

const bits = (member, filter) => ((member << 16) | filter) >>> 0;
const STATIC = 1, DEBRIS = 2, RAGDOLL = 4, PLAYER = 8;

export async function initPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const statics = [];
  const surfaceOf = new Map();
  let acc = 0;
  return {
    RAPIER, world, surfaceOf,
    GROUP: {
      STATIC: bits(STATIC, 0xffff),
      DEBRIS: bits(DEBRIS, STATIC | DEBRIS),
      RAGDOLL: bits(RAGDOLL, STATIC | RAGDOLL),
      PLAYER: bits(PLAYER, STATIC),
    },
    addStaticBox({ c, h, q, surface = 'concrete' }) {
      const d = RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2])
        .setCollisionGroups(bits(STATIC, 0xffff)).setFriction(0.8).setRestitution(0.15);
      if (q) d.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
      const col = world.createCollider(d);
      statics.push(col);
      surfaceOf.set(col.handle, surface);
      return col;
    },
    /** 地形高度場：at(i, j) 回傳第 i 欄（X）第 j 列（Z）的高度。 */
    addTerrain({ x0, z0, step, nx, nz, at, surface = 'dirt' }) {
      const H = new Float32Array(nx * nz), W = (nx - 1) * step, D = (nz - 1) * step;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) H[i * nz + j] = at(i, j);
      const col = world.createCollider(RAPIER.ColliderDesc.heightfield(nz - 1, nx - 1, H, { x: W, y: 1, z: D }).setTranslation(x0 + W / 2, 0, z0 + D / 2).setCollisionGroups(bits(STATIC, 0xffff)).setFriction(0.9).setRestitution(0.05));
      statics.push(col); surfaceOf.set(col.handle, surface); return col;
    },
    removeStatic(col) { const i = statics.indexOf(col); if (i < 0) return; statics.splice(i, 1); surfaceOf.delete(col.handle); world.removeCollider(col, false); },
    step(dt) {
      acc = Math.min(acc + dt, 4 / 60);
      while (acc >= 1 / 60) { world.step(); acc -= 1 / 60; }
    },
    clear() {
      for (const c of statics) world.removeCollider(c, false);
      statics.length = 0; surfaceOf.clear();
    },
  };
}
