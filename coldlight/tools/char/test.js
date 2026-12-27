import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadTrooperKit } from '/src/game/trooper.js';
import { initPhysics } from '/src/core/physics.js';
import { SETS } from './sets.js';

const U = new URLSearchParams(location.search), P = (k, d) => U.get(k) ?? d, N = (k, d) => +(U.get(k) ?? d);
const W = innerWidth, H = innerHeight, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.autoClear = false; document.body.append(renderer.domElement);
const phys = await initPhysics(); phys.addStaticBox({ c: [0, -0.5, 0], h: [30, 0.5, 30], surface: 'concrete' });
const kit = await loadTrooperKit({ base: '/assets/char/', phys, size: P('size', '2k') });
const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.03).texture;

/** 八個敵兵各做不同的事，量每幀 CPU 與繪製數。 */
async function perf() {
  const s = stage('game'), c = new THREE.PerspectiveCamera(60, W / H, 0.05, 60), kinds = ['rifle', 'rusher', 'heavy', 'sniper'], ts = Array.from({ length: 8 }, (_, i) => { const t = kit.create({ variant: kinds[i % 4], seed: i + 1 }); t.root.position.set((i % 4) * 1.4 - 2.1, 0, -Math.floor(i / 4) * 2); s.add(t.root); return t; }), aim = new THREE.Vector3(0, 1.5, 9), vel = ts.map(() => new THREE.Vector3()), out = {}, dir = new THREE.Vector3(0, 0, -1), hitAt = new THREE.Vector3(0, 1.3, 8);
  c.position.set(0, 1.6, 7); c.lookAt(0, 1, 0); const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)], step = f => { const tm = f / 60; ts.forEach((t, i) => { const sp = [0, 1.4, 2.6, 4.6, 0, 1, 2, 0][i], a = tm * 0.7 + i; vel[i].set(Math.sin(a) * sp, 0, Math.cos(a) * sp); if (f % 11 === i) t.fire(); if (f % 240 === i * 30) t.play(['reload', 'throw', 'melee', 'stagger'][(f / 240 + i) % 4 | 0]); t.update(1 / 60, { vel: vel[i], aim, aiming: i === 3 ? 0 : 1, crouch: i === 5 ? 1 : 0, alert: 1 }); }); };
  for (let f = 0; f < 400; f++) step(f);
  // performance.now 在瀏覽器只有 0.1 毫秒解析度，所以一次量 20 幀再平均
  const cpu = []; for (let k = 0; k < 90; k++) { const t0 = performance.now(); for (let f = 0; f < 20; f++) step(400 + k * 20 + f); cpu.push((performance.now() - t0) / 20); if (k % 10 === 9) await new Promise(r => setTimeout(r)); }
  out.update8 = { mean: +(cpu.reduce((a, b) => a + b) / cpu.length).toFixed(3), p95: +pct(cpu, 0.95).toFixed(3) };
  const rays = 4000, r0 = performance.now(); for (let i = 0; i < rays; i++) ts[i % 8].raycast(hitAt.set(Math.sin(i) * 0.3 + ts[i % 8].root.position.x, 1.2 + Math.cos(i) * 0.5, 8), dir, 60); out.raycastUs = +((performance.now() - r0) / rays * 1000).toFixed(2);
  const calls = sh => { renderer.shadowMap.enabled = sh; renderer.info.autoReset = false; const base = () => { renderer.info.reset(); renderer.render(s, c); return [renderer.info.render.calls, renderer.info.render.triangles]; }; base(); const a = base(); for (const t of ts) t.root.visible = false; const b = base(); for (const t of ts) t.root.visible = true; return { calls: (a[0] - b[0]) / 8, tris: Math.round((a[1] - b[1]) / 8) }; }; out.perTrooper = calls(false); out.withShadow = calls(true);
  const rend = []; for (let k = 0; k < 60; k++) { step(3000 + k); const t0 = performance.now(); renderer.render(s, c); rend.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); } out.renderCpu = +pct(rend, 0.5).toFixed(2);
  // 物理的 wasm 前幾十步還沒最佳化，先空跑再量；同時四具布娃娃翻滾，每 30 步平均一次
  const wt = n => { const w0 = performance.now(); for (let i = 0; i < n; i++) phys.world.step(); return +((performance.now() - w0) / n).toFixed(3); }; wt(300); out.physEmpty = wt(300); out.ragdoll4 = [];
  for (let round = 0; round < 3; round++) { const dead = Array.from({ length: 4 }, (_, i) => { const t = kit.create({ variant: kinds[i], seed: 40 + i }); t.root.position.set(i * 1.5, 0, 5); for (let f = 0; f < 5; f++) t.update(1 / 60, { vel: vel[0], aim }); t.die(new THREE.Vector3(20 * i, 10, -90), 'torso'); return t; }), seg = []; for (let b = 0; b < 6; b++) { const t0 = performance.now(); for (let f = 0; f < 30; f++) { phys.step(1 / 60); for (const t of dead) t.update(1 / 60); } seg.push(+((performance.now() - t0) / 30).toFixed(2)); } out.ragdoll4.push(seg.join('/')); for (const t of dead) t.dispose(); }
  window.__info = out; window.__ready = true;
}

/** mood：bright 用來檢查細節；game 模擬標竿影片的冷暗走廊。 */
function stage(mood, wall) {
  const s = new THREE.Scene(), dark = mood === 'game'; s.background = new THREE.Color(dark ? 0x23292c : 0x6b7378); s.environment = env; s.environmentIntensity = dark ? 0.16 : 0.75;
  const key = new THREE.DirectionalLight(dark ? 0xb9d2e6 : 0xffffff, dark ? 0.75 : 2.6); key.position.set(-2.5, 4.2, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 12 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; s.add(key, key.target);
  const rim = new THREE.DirectionalLight(dark ? 0xffd9a8 : 0xcfe4ff, dark ? 0.5 : 1.4); rim.position.set(3, 2.6, -3.2); s.add(rim, rim.target); s.key = key; s.rim = rim;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = dark ? '#3a3d3c' : '#80868a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = dark ? '#2b2e2d' : '#5c6266'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); g.lineWidth = 1; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const f = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f);
  if (wall) { const w = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshStandardMaterial({ color: 0x6b6f70, roughness: 0.92 })); w.position.set(0, 2, wall); w.receiveShadow = true; const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.07), new THREE.MeshStandardMaterial({ color: 0x2a3b49 })); b.position.set(0, 1.5, wall + 0.005); const u = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.5), new THREE.MeshStandardMaterial({ color: 0x8b8f8d, roughness: 0.95 })); u.position.set(0, 2.76, wall + 0.003); s.wall = new THREE.Group().add(w, u, b); s.add(s.wall); }
  return s;
}
if (P('set', '') === 'perf') { await perf(); await new Promise(() => {}); }
const set = SETS[P('set', 'aim')], cells = set.cells(U), cols = N('cols', set.cols ?? Math.ceil(Math.sqrt(cells.length))), rows = Math.ceil(cells.length / cols), cw = Math.floor(W / cols), ch = Math.floor(H / rows);
const mood = P('mood', set.mood ?? 'bright'), scene = stage(mood, set.wall), cam = new THREE.PerspectiveCamera(N('fov', set.fov ?? 28), cw / ch, 0.05, 60), v = new THREE.Vector3(), w = new THREE.Vector3(), info = [];
if (set.solid) phys.addStaticBox({ c: [0, 2, set.wall - 0.5], h: [10, 2, 0.5], surface: 'plaster' });
renderer.toneMappingExposure = N('exp', set.exp ?? (mood === 'game' ? 1 : 1.15));

/** 以固定步長推進到 at 秒，順便累計腳滑與瞄準誤差。 */
function simulate(c) {
  const t = kit.create({ variant: c.variant ?? P('variant', 'rifle'), seed: c.seed ?? 3 }), dt = 1 / 60, end = c.at ?? 0.5, ev = [...(c.events ?? [])]; let slip = 0, slipT = 0, aimErr = 0, handErr = 0, slide = 0, gap = 0, n = 0; const last = [new THREE.Vector3(), new THREE.Vector3()], was = [false, false];
  t.root.position.set(...(c.pos ?? [0, 0, 0])); t.root.rotation.y = c.yaw ?? 0; t.setLod(c.lod ?? N('lod', 0));
  for (let time = 0; time <= end + 1e-6; time += dt) {
    while (ev.length && time >= ev[0][0]) ev.shift()[1](t);
    const o = c.drive ? c.drive(time, t) : {}, vel = new THREE.Vector3(...(o.vel ?? [0, 0, 0])), aim = new THREE.Vector3(...(o.aim ?? [0, 1.5, 8])); if (o.local) { vel.applyAxisAngle(new THREE.Vector3(0, 1, 0), t.root.rotation.y); aim.applyAxisAngle(new THREE.Vector3(0, 1, 0), t.root.rotation.y).add(t.root.position); }
    if (!t.dead) t.root.position.addScaledVector(vel, dt); phys.step(dt); t.update(dt, { vel, aim, aiming: o.aiming ?? 1, crouch: o.crouch ?? 0, alert: o.alert ?? 1 });
    if (set.solid) t.back = Math.min(t.back ?? 9, ...t.p.map(p => t.toWorld(v.copy(p)).z));
    if (t.dead) {
      const D = t.dbg ??= { low: 9, peak: 0, shake: 0, sleep: 0, t0: time, last: null }, now = t.p.map(p => t.toWorld(p.clone())), age = time - D.t0; for (const p of now) D.low = Math.min(D.low, p.y);
      if (D.last) { const sp = Math.max(...now.map((p, i) => p.distanceTo(D.last[i]))) / dt; D.peak = Math.max(D.peak, sp); if (age > 2.5) D.shake = Math.max(D.shake, sp); } D.last = now; if (t.asleep && !D.sleep) D.sleep = age;
    }
    if (!t.dead && time > 0.3) {
      ['toeL', 'toeR'].forEach((k, i) => { t.joint(k, v); const on = t.feet[i].on; if (on && was[i]) { slip += Math.hypot(v.x - last[i].x, v.z - last[i].z); slipT += dt; } last[i].copy(v); was[i] = on; });
      t.muzzle(v, w); aimErr = Math.max(aimErr, w.angleTo(aim.clone().sub(v)) * 57.3); for (const s of ['R', 'L']) { const g = t.gun[s].p.clone(); if (s === 'L') { g.z += t.slide; slide = Math.max(slide, t.slide); } g.applyQuaternion(t.gq).add(t.gp); handErr = Math.max(handErr, g.distanceTo(t.p[s === 'R' ? 13 : 9])); } gap = Math.max(gap, ...t.feet.map((f, i) => (f.on ? f.ankle.distanceTo(t.p[i ? 20 : 16]) : 0))); n++;
    }
  }
  if (t.dbg) info.push(`${c.label} 最低骨點 ${(t.dbg.low * 100).toFixed(1)}cm 最快 ${t.dbg.peak.toFixed(1)}m/s 2.5秒後最大晃動 ${(t.dbg.shake * 100).toFixed(1)}cm/s 休眠 ${t.dbg.sleep.toFixed(1)}s 剛體數 ${phys.world.bodies.len()}`);
  else info.push(`${c.label ?? ''} 腳滑 ${(slip / Math.max(slipT, 1e-3) * 100).toFixed(1)}cm/s 槍口 ${aimErr.toFixed(2)}° 手 ${(handErr * 100).toFixed(1)}cm 滑握 ${(slide * 100).toFixed(1)}cm 踝 ${(gap * 100).toFixed(1)}cm`); if (set.solid) info.push(`骨點離牆最近 ${((t.back - set.wall) * 100).toFixed(1)}cm`); return t;
}
const built = cells.map(c => [c, simulate(c)]);
function draw() {
  for (const [, t] of built) t.root.updateMatrixWorld(true);
  renderer.setScissorTest(true); renderer.info.autoReset = false; renderer.info.reset();
  built.forEach(([c, t], i) => {
    const x = (i % cols) * cw, y = H - (Math.floor(i / cols) + 1) * ch; renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch); for (const [, o] of built) if (o !== t) scene.remove(o.root); scene.add(t.root);
    const o = { yaw: 20, pitch: 6, dist: 4.6, at: [0, 0.95, 0], ...set.cam, ...c.cam }; if (U.has('yaw')) o.yaw = N('yaw'); if (U.has('pitch')) o.pitch = N('pitch'); if (U.has('dist')) o.dist = N('dist'); if (U.has('at')) o.at = P('at').split(',').map(Number);
    const r = t.root.position, a = o.yaw * Math.PI / 180 + (o.follow === false ? 0 : t.root.rotation.y), b = o.pitch * Math.PI / 180, T = new THREE.Vector3(...o.at).add(o.body ? t.joint('hips', v).setY(0) : r); cam.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(o.dist).add(T); if (o.fov) cam.fov = o.fov; cam.aspect = cw / ch; cam.updateProjectionMatrix(); cam.lookAt(T);
    if (scene.wall) scene.wall.visible = c.wall !== false;
    if (c.ref) { const { dens, px, look } = c.ref, d = 1236 / dens, e = look === 'head' ? t.joint('head', v).add(w.set(0, 0.12, 0)) : kit.meta.lens.reduce((s, l) => s.add(w.set(...l.c)), v.set(0, 0, 0)).multiplyScalar(0.5).applyMatrix4(t.eyes.matrix).applyMatrix4(t.root.matrixWorld); cam.fov = 2 * Math.atan(ch / 2 / 1236) * 180 / Math.PI; cam.aspect = cw / ch; cam.position.set(e.x, 1.56, e.z + d); cam.rotation.set(0, 0, 0); cam.setViewOffset(cw, ch, cw / 2 - px[0], ch / 2 - (e.y - 1.56) * dens - px[1], cw, ch); } else cam.clearViewOffset();
    const lr = o.body ? t.joint('hips', w).setY(0) : r; for (const l of [scene.key, scene.rim]) { l.target.position.copy(lr); l.position.copy(lr).add(l === scene.key ? new THREE.Vector3(-2.5, 4.2, 3) : new THREE.Vector3(3, 2.6, -3.2)); }
    renderer.clear(); renderer.render(scene, cam);
  });
}
draw(); draw();
if (set.hull) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = 'position:fixed;inset:0'; document.body.append(cv); const g = cv.getContext('2d'), col = { head: '#ff5050', torso: '#ffd040', arm: '#50c0ff', leg: '#60ff70' }, tint = new THREE.Vector2(), rc = new THREE.Raycaster();
  built.forEach(([c, t], i) => { const o = { pitch: 6, ...set.cam, ...c.cam }, r = t.root.position, a = o.yaw * Math.PI / 180, b = o.pitch * Math.PI / 180, T = new THREE.Vector3(...o.at).add(r); cam.clearViewOffset(); cam.aspect = cw / ch; cam.updateProjectionMatrix(); cam.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(o.dist).add(T); cam.lookAt(T); cam.updateMatrixWorld();
    for (let y = 2; y < ch; y += 5) for (let x = 2; x < cw; x += 5) { rc.setFromCamera(tint.set(x / cw * 2 - 1, 1 - y / ch * 2), cam); const h = t.raycast(rc.ray.origin, rc.ray.direction, 50); if (h) { g.fillStyle = col[h.part]; g.fillRect((i % cols) * cw + x - 1, Math.floor(i / cols) * ch + y - 1, 2, 2); } } });
}
if (P('label', '1') === '1') built.forEach(([c], i) => { const d = document.createElement('div'); d.className = 'c'; d.style.left = (i % cols) * cw + 5 + 'px'; d.style.top = Math.floor(i / cols) * ch + 4 + 'px'; d.textContent = c.label ?? ''; document.body.append(d); });
window.__info = info; window.kit = kit; window.cells = built; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); window.__ready = true;
