import * as THREE from 'three';
import { STATIC_VS, STATIC_VS_PV } from './glsl.js';
import { surfaceFrag, GLASS_FRAG, SKY_FRAG, DOME_VS, DOME_FS, NIGHT_FS, CITY_FS, DUSK_FS } from './surfaces.js';
import { Trees } from './trees.js';
import { fetchBin } from './textures.js';

const KIND = { wall: 'wall', walltile: 'walltile', ceil: 'ceil', floor_tile: 'floor', floor_conc: 'floor', woodpaint: 'wood', metalpaint: 'metal', metal: 'metal', concrete: 'concrete', brickloose: 'brick', brickjag: 'brick', plasterloose: 'plasterchunk', paper: 'paper', tube: 'emissive', tube_on: 'emissive', exit: 'exit', ground: 'ground', water: 'water' };
const TEX = { tPaintA: 'paint_a', tPaintN: 'paint_n', tPlaster: 'plaster', tBreak: 'break', tBrick: 'brick', tBrickN: 'brick_n', tGrunge: 'grunge', tWoodA: 'wood_a', tWoodN: 'wood_n', tMetalA: 'metal_a', tMetalN: 'metal_n', tRust: 'rust', tDebris: 'debris', tDebrisN: 'debris_n' };
const halfToFloat = THREE.DataUtils.fromHalfFloat;
const FLOOR_SCALE = { floor_tile: 2 };
const half2 = (buf, o, n) => new THREE.BufferAttribute(typeof Float16Array === 'undefined' ? Float32Array.from(new Uint16Array(buf, o, n * 2), halfToFloat) : new Float16Array(buf, o, n * 2), 2);

/** 原始掃描太乾淨的道具，乘上一層舊化的顏色。推床的白布原本接近全新，在暗走廊裡遠看像一堆雪。 */
const AGED = { p_stretcher: [.50, .45, .355] };
export class Level {
  constructor(engine, phys) { this.e = engine; this.phys = phys; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.meshes = []; this.env = new Map(); this.disposables = []; this.sets = {}; this.emis = []; this.gates = new Map(); }
  async load(name, onProgress = () => {}) {
    const e = this.e, base = `assets/levels/${name}/`; this.name = name;
    const [meta, geo, pb] = await Promise.all([fetch(base + 'level.json').then(r => r.json()), fetchBin(base + 'geo.bin.gz'), fetchBin(base + 'probes.bin')]); onProgress(.3);
    this.meta = meta; const T = e.tex; this.gain = meta.gain ?? 1; e.cam.far = meta.far || 120; e.cam.updateProjectionMatrix(); e.S.uLmGain.value = this.gain;   // 很暗的戶外用較亮的天光烘焙，執行期再乘回來，對數編碼的精度才夠
    if (meta.terrain) this.setTerrain(await fetchBin(base + 'terrain.bin'));
    const ff = meta.sky.dome?.fog; if (ff) this.farFog = { uFogCol: { value: new THREE.Vector3(...ff.col) }, uFogUp: { value: new THREE.Vector4(...(ff.up || [1, 1, 1, 1])) }, uFogK: { value: ff.k }, uFogN: { value: ff.near || 0 }, ...(ff.box && { uFogB0: { value: new THREE.Vector3(...ff.box.slice(0, 3)) }, uFogB1: { value: new THREE.Vector3(...ff.box.slice(3)) } }) };   // 室內關卡從洞口看出去：外面用自己的亮霧，室內維持原本的暗霧
    if (meta.trees) { this.trees = new Trees(e, meta.trees, this.phys); await this.trees.load(); this.root.add(this.trees.root); if (ff) this.trees.root.traverse(o => o.material && Object.assign(o.material.uniforms, this.farFog)); }
    const o = { srgb: false, wrap: THREE.ClampToEdgeWrapping, mips: false }, set = (tag, b) => ({ lm: T.get(`${name}/lm${tag}`, { ...o, url: `${base}lm${tag}.webp` }), lmd: T.get(`${name}/lmd${tag}`, { ...o, url: `${base}lmd${tag}.webp` }), probes: this.makeProbes(b), env: new Map() });
    this.sets.base = set('', pb); if (meta.on) this.sets.on = set('_on', await fetchBin(base + 'probes_on.bin')); if (meta.pv) { this.pv = { base: await fetchBin(base + 'pv.bin.gz') }; if (meta.on) this.pv.on = await fetchBin(base + 'pv_on.bin.gz'); } this.lmU = { uLm: { value: null }, uLmd: { value: null } }; this.buildMeshes(geo); this.setState('base');
    for (const c of meta.colliders) { const k = this.phys?.addStaticBox({ c: c.c, h: c.h, q: c.q, surface: c.s }); if (c.t?.startsWith('gate:')) this.gate(c.t.slice(5)).cols.push(k); else if (c.t?.startsWith('tree:')) { const t = this.trees.t[+c.t.slice(5)]; t.col = k; t.def = { c: c.c, h: c.h, q: c.q, surface: c.s }; } }
    await T.done(k => onProgress(.3 + .6 * k)); return this;
  }
  /** 地形：等距高度格，畫面、碰撞、走路、特效都問同一個函式。 */
  setTerrain(buf) {
    const t = this.meta.terrain, H = new Uint16Array(buf), k = (t.hi - t.lo) / 65535, at = (i, j) => t.lo + H[j * t.nx + i] * k, cl = (v, n) => v < 0 ? 0 : v > n ? n : v;
    this.terrain = (x, z) => { const u = cl((x - t.x0) / t.step, t.nx - 1.001), v = cl((z - t.z0) / t.step, t.nz - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; this.phys?.addTerrain({ ...t, at });
  }
  makeProbes(buf) {
    const { n: [nx, ny, nz], min, max } = this.meta.probes, H = new Uint16Array(buf), N = nx * ny * nz, a = [0, 1, 2].map(() => new Uint16Array(N * 4));
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) { const h = H[i * 12 + c * 4 + k]; a[c][i * 4 + k] = this.gain === 1 ? h : THREE.DataUtils.toHalfFloat(halfToFloat(h) * this.gain); }
    const tex = a.map(d => { const t = new THREE.Data3DTexture(d, nx, nz, ny); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; this.disposables.push(t); return t; });
    return { tex, data: { a, nx, ny, nz, min, max } };
  }
  /** 整套光照（光照貼圖、探針、反射、燈管）一起換：停電與復電都是真的全域光照，不是疊一盞假燈。 */
  setState(k) {
    const s = this.sets[k], S = this.e.S; if (!s || this.state === k) return; this.state = k; this.lmU.uLm.value = s.lm; this.lmU.uLmd.value = s.lmd; const { min, max, nx, ny, nz } = this.probeData = s.probes.data; [S.uPr.value, S.uPg.value, S.uPb.value] = s.probes.tex; S.uPn.value.set(nx, nz, ny); S.uPmin.value.fromArray(min); S.uPinv.value.set(1 / (max[0] - min[0]), 1 / (max[1] - min[1]), 1 / (max[2] - min[2]));
    if (this.pv) for (const o of this.meshes) { const a = o.userData.pv?.[k]; if (a) { o.geometry.setAttribute('aLE', a[0]); o.geometry.setAttribute('aLD', a[1]); } }
    for (const [r, v] of this.env) { const c = s.env.get(r); if (c) { v.uEnv.value = c.tex; v.uEnvK.value = c.k; } } for (const m of this.emis) m.u.value.fromArray(m[k] || m.base);
  }
  // 可開啟的門：幾何跟著位移，開到一半就把碰撞盒拿掉
  gate(n) { if (!this.gates.has(n)) this.gates.set(n, { meshes: [], cols: [], k: 0, open: false, off: new THREE.Vector3() }); return this.gates.get(n); }
  openGate(n, { dx = 0, dy = 0, dz = 0, sec = 1.4, fall = false } = {}) { const g = this.gates.get(n); if (!g || g.open) return; Object.assign(g, { open: true, fall, sec: Math.max(sec, .01), off: new THREE.Vector3(dx, dy, dz) }); }
  unblock(g) { g.defs ??= this.meta.colliders.filter(c => c.t?.startsWith('gate:') && this.gates.get(c.t.slice(5)) === g).map(c => ({ c: c.c, h: c.h, q: c.q, surface: c.s })); for (const c of g.cols) this.phys.removeStatic(c); g.cols.length = 0; }
  /** 炸掉的油桶：原地翻倒、燒黑，不再擋子彈與腳步。 */
  topple(n, dx, dz) {
    const g = this.gates.get(n); if (!g || g.open) return; g.open = g.burnt = true; g.k = 1; this.unblock(g); const B = new THREE.Box3(); for (const o of g.meshes) B.union(o.userData.box); const c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), l = Math.hypot(dx, dz) || 1, R = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(dz / l, 0, -dx / l), 1.5), t = new THREE.Vector3(c.x + dx / l * .5, B.min.y + Math.min(s.x, s.z) * .46, c.z + dz / l * .5), M = new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    for (const o of g.meshes) { const u = o.userData; u.home ??= o.position.clone(); u.home0 ??= u.box.clone(); u.ghost = true; o.updateMatrix(); o.matrix.premultiply(M); u.box.copy(u.home0).applyMatrix4(M); const U = o.material.uniforms; u.albedo ??= U.tC; if (!this.soot) { this.soot = new THREE.DataTexture(new Uint8Array([34, 29, 26, 255]), 1, 1); this.soot.colorSpace = THREE.SRGBColorSpace; this.soot.needsUpdate = true; } if (U.tC) U.tC = { value: this.soot }; }
  }
  resetGates() { for (const g of this.gates.values()) { if (!g.open) continue; g.open = g.burnt = false; g.k = 0; for (const o of g.meshes) { const u = o.userData; u.ghost = false; if (u.albedo) o.material.uniforms.tC = u.albedo; } this.moveGate(g, 0); if (!g.cols.length) for (const c of g.defs || []) g.cols.push(this.phys.addStaticBox(c)); } }
  moveGate(g, k) { for (const o of g.meshes) { const u = o.userData, d = this.gd ??= new THREE.Vector3(); u.home ??= o.position.clone(); u.home0 ??= u.box.clone(); d.copy(g.off).multiplyScalar(k); o.position.copy(u.home).add(d); u.box.copy(u.home0).translate(d); o.updateMatrix(); o.updateMatrixWorld(true); } }   // 世界矩陣要當場更新：深度預繪在場景更新之前，慢一格就會留下一道黑影
  tick(dt) { for (const g of this.gates.values()) { if (!g.open || g.k >= 1) continue; g.k = Math.min(1, g.k + dt / g.sec); const e = g.fall ? g.k * g.k : g.k * g.k * (3 - 2 * g.k); this.moveGate(g, e); if (g.k > .55 && g.cols.length) this.unblock(g); } }
  // CPU 端的環境光亮度，給自動曝光與粒子著色用
  ambient(p, out = new THREE.Vector3()) {
    const { a, nx, ny, nz, min, max } = this.probeData, f = (v, i, n) => Math.min(n - 1, Math.max(0, Math.round((v - min[i]) / (max[i] - min[i]) * (n - 1)))), i = (f(p.y, 1, ny) * nz + f(p.z, 2, nz)) * nx + f(p.x, 0, nx);
    return out.set(halfToFloat(a[0][i * 4]), halfToFloat(a[1][i * 4]), halfToFloat(a[2][i * 4]));
  }
  roomAt(p) { for (const [k, r] of Object.entries(this.meta.rooms)) if (p.x > r.x0 - .15 && p.x < r.x1 + .15 && p.z > r.z0 - .15 && p.z < r.z1 + .15) return k; return null; }
  buildMeshes(buf) {
    const e = this.e, S = e.S, T = e.tex, m = this.meta;
    for (const [k, r] of Object.entries(m.rooms)) this.env.set(k, { uEnv: { value: e.blackCube }, uEnvK: { value: 0 }, uEnvPos: { value: new THREE.Vector3(...(r.env || [(r.x0 + r.x1) / 2, (r.y || 0) + Math.min(1.6, r.H / 2), (r.z0 + r.z1) / 2])) }, uEnvMin: { value: new THREE.Vector3(r.x0, r.y || 0, r.z0) }, uEnvMax: { value: new THREE.Vector3(r.x1, (r.y || 0) + r.H, r.z1) }, uY0: { value: r.y || 0 } });
    const tex2 = (a, n, s) => ({ [a]: { value: T.get(n, { srgb: true }) }, [s]: { value: T.get(n + '_n', { srgb: false }) } }); this.mir = { tMir: { value: null }, uMir: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uDrop: { value: new THREE.Vector4() } };
    const texU = Object.fromEntries(Object.entries(TEX).map(([u, n]) => [u, { value: T.get(n) }]));
    const lm = { ...this.lmU, uLmGain: S.uLmGain }; let pvo = 0;
    for (const g of m.geo) {
      const [cell, gate] = g.cell.split('|');
      const geo = new THREE.BufferGeometry(), at = (A, o, n, s, norm) => new THREE.BufferAttribute(new A(buf, o, n * s), s, norm);
      geo.setAttribute('position', at(Uint16Array, g.p, g.nv, 4, true)); geo.setAttribute('normal', at(Int8Array, g.n, g.nv, 4, true)); geo.setAttribute('uv', half2(buf, g.u0, g.nv)); geo.setAttribute('uv1', at(Uint16Array, g.u1, g.nv, 2, true)); geo.setAttribute('color', at(Uint8Array, g.c, g.nv, 4, true));
      geo.setIndex(new THREE.BufferAttribute(new (g.i32 ? Uint32Array : Uint16Array)(buf, g.i, g.ni), 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .9);
      const prop = g.mat.startsWith('p_'), kind = prop ? 'prop' : KIND[g.mat] || (g.mat.startsWith('s_') ? 'scan' : g.mat.startsWith('floor_') ? 'floor' : g.mat.startsWith('sign_') ? 'sign' : g.mat.startsWith('emi_ember') ? 'ember' : g.mat.startsWith('emi_') ? 'emissive' : 'concrete'), u = { ...S, ...lm, ...this.env.get(cell.split(':')[0]), ...texU }; let mat; if (this.farFog && m.rooms[cell.split(':')[0]]?.zone === 'outdoor') Object.assign(u, this.farFog);
      if (kind === 'ground') Object.assign(u, tex2('tSoil', 'l4_soil', 'tSoilN'), tex2('tLeaf', 'l4_leaf', 'tLeafN'), tex2('tMud', 'l4_mud', 'tMudN'));
      if (kind === 'scan') Object.assign(u, tex2('tS', g.mat.slice(2), 'tSn'), { uScan: { value: new THREE.Vector2(...(m.scan?.[g.mat] || [1, 1])) } });
      if (kind === 'water') Object.assign(u, this.mir);
      if (kind === 'sign') u.tSign = { value: T.get(m.sign, { srgb: true, wrap: THREE.ClampToEdgeWrapping }) };   // 招牌、看板、亮著的窗：同一張圖集，亮度跟著供電狀態換
      if (prop) { u.tC = { value: T.get(`props/${g.mat.slice(2)}_c`, { srgb: true, flip: false }) }; u.tN = { value: T.get(`props/${g.mat.slice(2)}_n`, { srgb: false, flip: false }) }; u.uPropK = { value: new THREE.Vector3(...(AGED[g.mat] || [1, 1, 1])).multiplyScalar(m.propK?.[g.mat] ?? 1) }; }
      if (kind === 'floor') { u.tFloor = { value: T.get(g.mat) }; u.tFloorN = { value: T.get(g.mat + '_n') }; u.uScale = { value: m.floorScale?.[g.mat] ?? FLOOR_SCALE[g.mat] ?? 3.4 }; }
      const sg = kind === 'floor' && m.mirror?.[cell]; if (sg) { u.tSign = { value: T.get(m.sign, { srgb: true, wrap: THREE.ClampToEdgeWrapping }) }; const v4 = k => ({ value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(...(sg[i]?.[k] || [0, 0, 1, 1]))) }), E = k => ['neon', 'ad', 'win'].map(n => m.emi['sign_' + n]?.[k][0] || 0); Object.assign(u, { uSgC: v4('c'), uSgR: v4('r'), uSgU: v4('u'), uSgF: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector2(...(sg[i]?.f || [255, 0]))) }, uSgN: { value: Math.min(8, sg.length) }, uSgE: { value: new THREE.Vector3(...E('base')) } }); this.emis.push({ u: u.uSgE, base: E('base'), on: E('on') }); }   // 濕地上的招牌倒影
      if (kind === 'metal') u.uMetal = { value: g.mat === 'metal' ? .85 : 0 };
      if (kind === 'wall' || kind === 'walltile') u.uUp = { value: new THREE.Vector3(...m.rooms[cell].up) };
      if (kind === 'emissive' || kind === 'ember' || kind === 'sign') { const c = m.emi?.[g.mat] || { base: g.mat === 'tube_on' ? [9, 10.4, 11] : [0, 0, 0] }; u.uEmi = { value: new THREE.Vector3(...c.base) }; u.uEmiA = { value: new THREE.Vector3(...(c.alb || [.55, .56, .54])) }; this.emis.push({ u: u.uEmi, ...c }); }
      let pv = null; if (prop && this.pv) { pv = Object.fromEntries(Object.entries(this.pv).map(([k, b]) => [k, [0, 1].map(i => new THREE.BufferAttribute(new Uint8Array(b, pvo + i * g.nv * 4, g.nv * 4), 4, true))])); pvo += g.nv * 8; }
      if (g.mat === 'glass') mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: STATIC_VS, fragmentShader: GLASS_FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      else mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: pv ? STATIC_VS_PV : STATIC_VS, fragmentShader: surfaceFrag(sg ? 'floorsign' : kind, !!pv), uniforms: u, side: kind === 'paper' || prop || kind === 'scan' ? THREE.DoubleSide : THREE.FrontSide });
      const o = new THREE.Mesh(geo, mat), b = g.box; o.position.set(b[0], b[1], b[2]); o.scale.set(Math.max(b[3] - b[0], 1e-6), Math.max(b[4] - b[1], 1e-6), Math.max(b[5] - b[2], 1e-6)); if (o.isMesh && (kind === 'floor' || g.mat === 'ceil')) { o.position.x -= .012; o.position.z -= .012; o.scale.x += .024; o.scale.z += .024; } else if (kind === 'wall' || kind === 'walltile') { o.position.y -= .012; o.scale.y += .024; } /* 各面往外多伸 1.2 公分，接縫才不會漏出外面的天空 */ o.updateMatrix(); o.matrixAutoUpdate = false; o.frustumCulled = false;
      o.userData = { cell, mat: g.mat, box: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) }; if (pv) o.userData.pv = pv; o.userData.solid = g.mat !== 'glass'; o.userData.big = ['wall', 'walltile', 'ceil', 'ground'].includes(g.mat) || kind === 'floor'; if (kind === 'water') o.userData.solid = false; if (gate) { o.userData.gate = gate; const d = m.doors.find(d => d.gate === gate); if (d) o.userData.cell2 = d.a === cell ? d.b : d.a; } o.name = `${g.cell}/${g.mat}`; if (gate) this.gate(gate).meshes.push(o); o.renderOrder = g.mat === 'glass' ? 50 : o.userData.big ? 12 : 10;
      this.root.add(o); this.meshes.push(o);
    }
    // 窗外：陰天亮霧＋枯樹剪影，亮度跟烘焙用的天光一致。戶外關卡改用圓頂：顏色就是霧色，遠樹畫在上面
    const dome = m.sky.dome, sky = dome ? new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...S, ...this.farFog, tFar: { value: T.get(dome.far, { srgb: false, mips: false }) }, tGrunge: { value: T.get('grunge') }, uTree: { value: new THREE.Vector3(...dome.tree) }, uSky: { value: new THREE.Vector3(...(dome.sky || [0, 0, 0])) }, uFarE: { value: new THREE.Vector2(...(dome.el || [-6, 50])) } }, vertexShader: DOME_VS, fragmentShader: dome.city ? CITY_FS : dome.dusk ? DUSK_FS : dome.sky ? NIGHT_FS : DOME_FS })) : new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(46, -30), new THREE.Vector2(46, 30), new THREE.Vector2(0, 30)], 48), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...S, uSky: { value: new THREE.Vector3(...m.sky.color).multiplyScalar(m.sky.strength) } }, vertexShader: 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', fragmentShader: SKY_FRAG }));
    if (dome?.city) { const u = sky.material.uniforms.uCity = { value: new THREE.Vector3(...dome.city.base) }; this.emis.push({ u, ...dome.city }); }   // 遠方高樓的燈也跟著供電狀態
    sky.frustumCulled = false; sky.renderOrder = 40; if (!dome) sky.position.y = 8; sky.updateMatrix(); this.root.add(sky); this.sky = sky; e.solid = this.root;
    this.bounds = new THREE.Box3(); for (const o of this.meshes) this.bounds.union(o.userData.box);
  }
  // 太陽陰影另外加上碰撞盒：可見牆面只是薄片，交界處會漏光；實心盒把縫補滿
  casters() {
    if (!this.meta.sun.strength) return [];
    const box = new THREE.BoxGeometry(2, 2, 2), g = new THREE.Group(), out = this.meshes.filter(o => o.userData.mat !== 'glass' && o.userData.mat !== 'paper' && !o.userData.cell.endsWith(':far'));
    for (const c of this.meta.colliders) { if (['glass', 'leaf', 'prop', 'exit', 'rail', 'ramp'].includes(c.t) || c.t?.startsWith('gate:')) continue; const m = new THREE.Mesh(box); m.position.fromArray(c.c); m.scale.fromArray(c.h); if (c.q) m.quaternion.fromArray(c.q); g.add(m); out.push(m); }
    g.updateMatrixWorld(true); return out;
  }
  /** 從所在房間出發，穿過門洞往外找看得到的房間；每過一道門，可視範圍就縮成門洞在畫面上的矩形。 */
  visible(cam, out = this.vis ??= new Map()) {
    out.clear(); const m = this.vp ??= new THREE.Matrix4(), v = new THREE.Vector4(), P = cam.position; m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const start = this.meta.open ? null : this.roomAt(P); if (!start) return null;   // 戶外沒有門洞可剔除，只靠視錐
    const go = (room, r, path) => {
      const o = out.get(room); if (o) { o[0] = Math.min(o[0], r[0]); o[1] = Math.min(o[1], r[1]); o[2] = Math.max(o[2], r[2]); o[3] = Math.max(o[3], r[3]); } else out.set(room, [...r]);
      if (path.length > 6) return;
      for (const d of this.meta.doors) {
        const to = d.a === room ? d.b : d.b === room ? d.a : null; if (!to || path.includes(to) || d.gate && this.gates.get(d.gate)?.open === false || d.only && d.only !== room) continue;   // 門洞標了 gate 就跟著門的開關：關著不畫門後
        const ax = d.ax === 'x', near = Math.abs(ax ? P.z - d.c[2] : P.x - d.c[0]) < .7 && Math.abs(ax ? P.x - d.c[0] : P.z - d.c[2]) < d.w / 2 + .5; let q = [9, 9, -9, -9], front = 0;
        if (near) q = [-1, -1, 1, 1]; else {
          for (let i = 0; i < 4; i++) { const s = (i & 1 ? .5 : -.5) * (d.w + .1), y = d.y0 + (i >> 1) * d.h; v.set(d.c[0] + (ax ? s : 0), y, d.c[2] + (ax ? 0 : s), 1).applyMatrix4(m); if (v.w > .05) { front++; const x = v.x / v.w, z = v.y / v.w; q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], z); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], z); } }
          if (!front) continue; if (front < 4) q = [-1, -1, 1, 1];
        }
        const n = [Math.max(r[0], q[0]), Math.max(r[1], q[1]), Math.min(r[2], q[2]), Math.min(r[3], q[3])]; if (n[0] >= n[2] || n[1] >= n[3]) continue; go(to, n, [...path, room]);
      }
    };
    go(start, [-1.02, -1.02, 1.02, 1.02], []); return out;
  }
  /** 由近到遠畫，讓近處的牆先寫深度，遠處被擋住的像素就不用著色。 */
  cull(frustum, cam) {
    if (cam) { this.trees?.update(cam, frustum); this.mir.uRes.value.set(this.e.w, this.e.h); }
    const vis = this.vis = cam && this.visible(cam); if (this.trees && cam && !this.meta.open) this.trees.root.visible = !vis || [...vis.keys()].some(k => this.meta.rooms[k].zone === 'outdoor'); const f = this.sub ??= new THREE.Frustum(), pm = this.subM ??= new THREE.Matrix4(), fr = this.fr ??= new Map(); let n = 0;
    if (vis) for (const [k, r] of vis) { let s = fr.get(k); if (!s) fr.set(k, s = new THREE.Frustum()); const w = r[2] - r[0], h = r[3] - r[1]; pm.set(2 / w, 0, 0, -(r[0] + r[2]) / w, 0, 2 / h, 0, -(r[1] + r[3]) / h, 0, 0, 1, 0, 0, 0, 0, 1).multiply(this.vp); s.setFromProjectionMatrix(pm); }
    for (const o of this.meshes) { const u = o.userData, c = vis && !vis.has(u.cell) && u.cell2 || u.cell, a = vis ? vis.has(c) && fr.get(c) : frustum; o.visible = !!a && a.intersectsBox(u.box); if (o.visible) { n++; if (cam && u.mat !== 'glass') o.renderOrder = 10 + Math.min(28, u.box.distanceToPoint(cam.position) + (u.big ? .5 : 0)); } }
    return n;
  }
  captureEnv() {
    const e = this.e, r = e.r; e.scene.updateMatrixWorld(true); for (const o of this.meshes) o.visible = true;
    for (const st of Object.keys(this.sets).reverse()) { this.setState(st); for (const v of this.env.values()) { v.uEnv.value = e.blackCube; v.uEnvK.value = 0; } const out = []; for (const [k, v] of this.env) { const rt = new THREE.WebGLCubeRenderTarget(e.q.texSize > 1024 && this.meta.envRes || 128, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.05, 80, rt); cc.position.copy(v.uEnvPos.value); e.S.uCam.value.copy(cc.position); this.trees?.update(cc, null); cc.update(r, e.scene); out.push([k, v, rt]); this.disposables.push(rt); }
      const a = new THREE.Vector3(); for (const [k, v, rt] of out) { this.ambient(v.uEnvPos.value, a); const q = { tex: rt.texture, k: 1 / Math.max(.2126 * a.x + .7152 * a.y + .0722 * a.z, .004) }; this.sets[st].env.set(k, q); v.uEnv.value = q.tex; v.uEnvK.value = q.k; } }
  }
  dispose() { this.trees?.dispose(); for (const o of this.meshes) { o.geometry.dispose(); o.material.dispose(); } for (const d of this.disposables) d.dispose(); this.root.removeFromParent(); this.phys?.clear(); }
}
