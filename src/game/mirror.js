import * as THREE from 'three';
const LAYER = 3, PI = Math.PI;
/**
 * 水面倒影：把鏡頭翻到水面底下，只畫天空、樹和玩家自己。
 * 翻轉後的鏡頭用正常的右手座標（上方向反過來），畫面因此上下顛倒，水面著色器取樣時再翻回來。
 */
export class Mirror {
  constructor(g, y) {
    this.g = g; this.y = y; this.on = false; const e = g.e, L = g.level;
    this.rt = new THREE.WebGLRenderTarget(Math.round(e.w * .75), Math.round(e.h * .75), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(LAYER); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.keep = new THREE.Vector3();
    L.sky.layers.enable(LAYER); L.trees?.root.traverse(o => { if (o.isMesh) o.layers.enable(LAYER); });
    // 玩家自己：外層群組負責「俯身看水」的傾斜，裡面的骨架照平常的方式擺
    this.lean = new THREE.Group(); this.lean.matrixAutoUpdate = false; e.scene.add(this.lean); const t = this.t = g.dir.kit.create({ variant: 'rifle', seed: 7 }); this.lean.add(t.root); t.root.traverse(o => { if (o.isMesh) { o.layers.set(LAYER); o.frustumCulled = false; } }); t.eyes.visible = false;
    this.pose = { back: 1.40, down: .30, tilt: 80, crouch: 0, aimY: -.55, aimZ: 1.6, h: .74, r: 2.45, fov: 35, pitch: -80, gain: .5 }; this.v = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.lean.visible = false;
  }
  /** 把自己擺在鏡頭後下方，朝 yaw（敵兵的角度定義，弧度）俯身 */
  place(cam, yaw, dt) {
    const o = this.pose, s = Math.sin(yaw), c = Math.cos(yaw), P = this.t.root.position.set(cam.position.x - s * o.back, cam.position.y - o.down, cam.position.z - c * o.back); this.t.root.rotation.y = yaw; this.aim.set(P.x + s * o.aimZ, P.y + 1.3 + o.aimY, P.z + c * o.aimZ);
    this.t.update(dt, { vel: this.v.set(0, 0, 0), aim: this.aim, aiming: 0, crouch: o.crouch, alert: .6 }); const R = this.lean.matrix.makeRotationAxis(new THREE.Vector3(c, 0, -s), o.tilt * PI / 180), q = P.clone().applyMatrix4(R); R.setPosition(P.x - q.x, P.y - q.y, P.z - q.z); this.lean.matrixWorldNeedsUpdate = true;
  }
  /** body：要不要映出玩家自己（只有低頭看水的鏡頭要；平常走近只映天空和樹） */
  show(on, body = on) { this.on = on; this.lean.visible = body; this.g.level.mir.tMir.value = on ? this.rt.texture : null; this.g.level.mir.uMir.value.x = on ? 1 : 0; this.g.level.mir.uDrop.value.w = 0; this.g.e.onMirror = on ? r => this.render(r) : null; if (!on) this.t.eyes.visible = false; }
  eyes(on) { this.t.eyes.visible = on; }
  /** 滴一滴水：漣漪從 (x, z) 往外擴 */
  drop(x, z, k = .012) { this.g.level.mir.uDrop.value.set(x, z, this.g.e.S.uTime.value, k); }
  render(r) {
    if (this.g.level.mir.uMir.value.x <= 0) return;
    const { g, cam: c, y } = this, m = g.e.cam, a = m.matrixWorld.elements, S = g.e.S, T = g.level.trees; c.matrixWorld.set(a[0], -a[4], a[8], a[12], -a[1], a[5], -a[9], 2 * y - a[13], a[2], -a[6], a[10], a[14], 0, 0, 0, 1); c.position.setFromMatrixPosition(c.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(m.projectionMatrix); c.projectionMatrixInverse.copy(m.projectionMatrixInverse);
    this.keep.copy(S.uCam.value); S.uCam.value.copy(c.position); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); T?.update(c, this.fr);
    r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(true, true, false); r.render(g.e.scene, c); S.uCam.value.copy(this.keep); T?.update(m, g.fr);
  }
  dispose() { this.show(false); this.t.dispose(); this.lean.removeFromParent(); this.rt.dispose(); const L = this.g.level; L.sky.layers.disable(LAYER); }
}
