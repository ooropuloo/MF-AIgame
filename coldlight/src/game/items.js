import * as THREE from 'three';
import { dynMaterial } from '../core/dynamic.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 撿拾物與互動點。彈藥走過就撿；文件與開關要按互動鍵。 */
export class Items {
  constructor(g) { this.g = g; this.list = []; this.uses = []; this.build(); }
  build() {
    const e = this.g.e, vm = this.g.vm, mag = new THREE.Group(); vm.root.updateMatrixWorld(true); const inv = vm.node.Magazine.matrixWorld.clone().invert();
    // 掉在地上的彈匣直接用手上那把槍的彈匣模型
    vm.node.Magazine.traverse(o => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, dynMaterial(e, { ...o.material.userData.src, view: false })); new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).decompose(m.position, m.quaternion, m.scale); mag.add(m); });
    const b = new THREE.Box3().setFromObject(mag), c = b.getCenter(V()); for (const m of mag.children) m.position.sub(c); const w = V(); vm.node.Magazine.getWorldScale(w); mag.scale.copy(w); const hold = new THREE.Group(); hold.add(mag); mag.rotation.z = Math.PI / 2; this.mag = hold;
    const card = (w, h, d, tint, rough = .8, metal = 0) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dynMaterial(e, { tint, rough, metal }));
    const can = this.can = new THREE.Group(), olive = [.056, .064, .036]; const body = card(.15, .155, .28, olive, .62, .25); body.position.y = .0775; const lid = card(.162, .026, .292, [.050, .058, .032], .55, .3); lid.position.y = .166; const hd = card(.018, .012, .13, [.03, .03, .03], .5, .6); hd.position.y = .187; const la = card(.03, .07, .008, [.045, .05, .032], .5, .5); la.position.set(0, .125, .148); const st = card(.151, .034, .13, [.34, .30, .10], .8); st.position.set(0, .085, 0); can.add(body, lid, hd, la, st);
    const paper = this.paper = new THREE.Group(); for (let i = 0; i < 3; i++) { const p = card(.21, .0015, .297, i ? [.42, .40, .34] : [.50, .47, .40], .95); p.position.set(i * .006 - .006, .001 + i * .0018, i * -.004); p.rotation.y = (i - 1) * .06; paper.add(p); } const clip = card(.03, .006, .012, [.4, .4, .42], .3, .9); clip.position.set(0, .007, -.14); paper.add(clip);
  }
  mesh(type) { if (type === 'rocket') { const o = new THREE.Group(), L = this.g.rpg; for (const [x, z, a] of [[-.05, 0, .06], [.06, .05, -.10]]) { const q = L.prop(['round']); q.position.set(x, .045, z + .31); q.rotation.set(0, a, x * 9, 'YXZ'); o.add(q); } return o; } if (type === 'nade') { const g = new THREE.Group(); for (const m of this.g.vm.nade.children) { const q = new THREE.Mesh(m.geometry, this.nadeMat ??= dynMaterial(this.g.e, { tint: [.060, .072, .040], rough: .62, metal: .1 })); q.position.copy(m.position); g.add(q); } g.rotation.z = 1.4; const h = new THREE.Group(); g.position.y = .034; h.add(g); const g2 = g.clone(); g2.position.set(.09, .034, .05); g2.rotation.y = 1.1; h.add(g2); return h; } return { ammo: this.can, mag: this.mag, intel: this.paper }[type].clone(); }
  place(defs = [], taken) { defs.forEach((d, i) => { if (taken.has(i)) return; const [type, x, z, text] = d; this.add({ type, x, z, text, id: i }); }); }
  add(o) {
    const g = this.g, f = g.nav.height(o.x, o.z), y = o.y ?? (() => { const h = g.world.cast(V(o.x, f + 1.5, o.z), V(0, -1, 0), 1.6, false); return h ? f + 1.5 - h.dist : f; })(), m = this.mesh(o.type); m.position.set(o.x, y, o.z); m.rotation.y = (o.x * 7.3 + o.z * 3.1) % 6.28; if (o.type === 'mag') m.position.y = y + .016; m.traverse(q => { q.frustumCulled = false; }); g.e.scene.add(m); m.updateMatrixWorld(true); const it = { ...o, y, m, p: V(o.x, y + .1, o.z), t: 0 }; this.list.push(it);
    if (o.type === 'intel') it.use = this.addUse({ at: [o.x, y + .1, o.z], r: 1.9, label: '讀取文件', hold: .35, on: () => { g.audio.play('pickup_item'); g.stats.intel++; g.hud.say('文件', o.text, 5.2); this.take(it); } }); return it;
  }
  /** 狙擊手倒下：手上那把槍留下來讓人撿。槍先跟著屍體一起落地，屍體停了或被收走就留在原地。多人時每個人各看各的，各撿一把 */
  fallen(f) {
    const g = this.g, a = f.t.rig.gun, geo = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(a.geometry.attributes)) geo.setAttribute(k, v); geo.setIndex(a.geometry.index); geo.setDrawRange(...f.t.kit.guns.sniper.lod[0]); const m = new THREE.Mesh(geo, a.material); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; g.e.scene.add(m); a.visible = false;
    const it = { type: 'gun', m, f, src: a, mid: V(0, 0, -.18), p: V(f.pos.x, f.pos.y + .1, f.pos.z), t: 0 }; this.list.push(it); it.use = this.addUse({ at: it.p.toArray(), r: 1.9, near: 1.5, hold: .3, label: '撿起狙擊槍', on: () => { const n = g.combat.loot(); g.hud.toast(`狙擊槍　${n} 發`); g.audio.play('pickup_item'); this.take(it); } }); this.trail(it); return it;
  }
  trail(it) { const { m, f, src } = it; if (f.t.rig.gun !== src || !f.t.root.parent || !this.g.dir.list.includes(f)) { it.f = null; return; } f.t.root.updateWorldMatrix(true, false); m.matrix.multiplyMatrices(f.t.root.matrixWorld, src.matrix); m.matrixWorld.copy(m.matrix); it.p.copy(it.mid).applyMatrix4(m.matrix); it.use.p.copy(it.p); if (f.t.asleep) it.f = null; }
  take(it) { if (it.id !== undefined) this.g.taken.add(it.id); it.m.removeFromParent(); this.list.splice(this.list.indexOf(it), 1); it.use?.off(); }
  /** near：靠近就能按，不必看著它；給數字＝高低差多少公尺以內才算靠近。正眼看著的東西還是優先。 */
  addUse(o) { const u = { r: 1.6, hold: 0, ...o, p: V(...o.at), k: 0, done: false, off: () => { const i = this.uses.indexOf(u); if (i >= 0) this.uses.splice(i, 1); } }; this.uses.push(u); return u; }
  clear() { for (const i of this.list) i.m.removeFromParent(); this.list.length = 0; this.uses.length = 0; this.g.hud.prompt(null); }
  update(dt, I) {
    const g = this.g, p = g.player, c = g.combat, d = this.dv ??= V();
    for (const it of [...this.list]) {
      it.t += dt; if (it.f) this.trail(it); if (it.type === 'gun') { if (c.guns.snipe) it.use.off(); } if (it.type === 'intel' || Math.hypot(it.p.x - p.pos.x, it.p.z - p.pos.z) > 1.15 || Math.abs(it.p.y - p.pos.y) > 1.5) continue;
      if (it.type === 'rocket') { if (!g.rpg?.own) continue; const n = g.rpg.add(it.n || 2); if (!n) { this.full('火箭彈已滿'); continue; } g.hud.toast(`火箭彈 +${n}`); g.audio.play('pickup_ammo'); }
      else if (it.type === 'gun') { if (!c.guns.snipe) continue; const n = c.loot(); if (!n) { this.full('狙擊槍子彈已滿'); continue; } g.hud.toast(`狙擊槍子彈 +${n}`); g.audio.play('pickup_ammo'); }
      else if (it.type === 'nade') { if (c.grenades >= c.s.nadeMax) { this.full('手榴彈已滿'); continue; } const n = Math.min(2, c.s.nadeMax - c.grenades); c.grenades += n; g.hud.toast(`手榴彈 +${n}`); g.audio.play('pickup_item'); }
      else { if (!c.supply(it.type === 'ammo' ? 90 : it.n || 30)) { this.full('彈藥已滿'); continue; } g.hud.toast(c.lastGain ? `${c.s.jet ? '燃料' : '彈藥'} +${c.lastGain}` : '補了其他武器的彈藥'); g.audio.play('pickup_ammo'); }
      this.take(it);
    }
    let best = null, bd = .62; for (const u of this.uses) { d.subVectors(u.p, p.cam); const L = Math.hypot(d.x, d.z); if (L > u.r) continue; const near = u.near && Math.abs(d.y) < (u.near === true ? 9 : u.near), k = Math.max(d.normalize().dot(p.fwd), near ? .63 : -1); if (k > bd) { bd = k; best = u; } }
    if (best) { if (I.held('use')) { best.k += best.hold ? dt / best.hold : 1; if (best.k >= 1) { best.done = true; I.up('use'); best.on?.(); if (this.uses.includes(best) && !best.keep) best.off(); g.hud.prompt(null); return; } } else best.k = Math.max(0, best.k - dt * 3); g.hud.prompt(best.label, best.k, best.hold > .5); } else g.hud.prompt(null);
  }
  full(t) { const n = this.g.time; if (n - (this.ft ?? -9) > 4) { this.ft = n; this.g.hud.toast(t); } }
}
