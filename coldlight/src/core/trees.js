// 枯樹林：幾種樹各做三級細節，實例化一次畫完。頂點存「枝幹中心線＋半徑」，遠處的細枝撐到至少半個像素再淡入霧色，才不會閃爍。
import * as THREE from 'three';
import { HEAD, LIGHT, TBN } from './glsl.js';
import { fetchBin } from './textures.js';

const VS = /* glsl */`precision highp float;
in vec4 position; in vec3 normal; in vec2 uv; in mat4 instanceMatrix;
uniform mat4 viewMatrix, projectionMatrix; uniform float uPix, uTime; uniform vec3 uCam; uniform vec2 uCut;
out vec3 vW, vN; out vec2 vUv; out float vK;
void main() {
  vec4 c = instanceMatrix * vec4(position.xyz, 1.); vec4 b = instanceMatrix[3]; float h = max(position.y - 1.5, 0.), ph = b.x * .7 + b.z * .9, up = instanceMatrix[1].y / length(instanceMatrix[1].xyz);
  c.xz += vec2(sin(uTime * .8 + ph + h * .22), cos(uTime * .63 + ph * 1.3 + h * .17)) * (h * h * .00026 * up + .012 * smoothstep(.02, .004, position.w) * sin(uTime * 2.3 + position.y * 3.1 + ph));
  float s = length(instanceMatrix[1].xyz), r = position.w * s, z = max(-(viewMatrix * c).z, .05), need = .58 * z / (uPix * projectionMatrix[1][1]), k = min(1., r / need); r = max(r, need);
  vec3 n = normalize(mat3(instanceMatrix) * normal); vW = c.xyz + n * r; vN = n; vUv = uv; vK = max(k, .12) * smoothstep(uCut.y, uCut.x, distance(b.xz, uCam.xz)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const FS = /* glsl */`${HEAD}${LIGHT}${TBN}
in vec3 vW, vN; in vec2 vUv; in float vK; out vec4 o; uniform sampler2D tBark, tBarkN; uniform vec3 uTint;
void main() {
  vec3 V = uCam - vW; float dist = length(V); V /= dist; vec3 N = normalize(vN); vec4 a = texture(tBark, vUv);
  #ifdef NEAR
  if (dist < 9.) { vec4 n = textureGrad(tBarkN, vUv, dFdx(vUv), dFdy(vUv)); N = nmap(tbn(N, vW, vUv), nxy(n.rg) * 1.3 * sat(2. - dist * .22)); a.rgb *= mix(.45, 1., n.a); }
  #endif
  vec3 E, D; probe(vW, N, E, D); vec3 alb = a.rgb * uTint * mix(1.15, .80, smoothstep(.6, 0., vUv.y)), c = alb * E;   // 樹根一帶偏濕
  for (int i = 0; i < uNL; i++) { vec3 l = uLP[i].xyz - vW; float d2 = dot(l, l), w = sat(1. - d2 * uLP[i].w); if (w <= 0.) continue; l /= sqrt(d2); vec3 k = uLC[i] * (w * w / (d2 + .24)); if (i == 0 && uSpot.x > .5) { float q = dot(-l, uSpotDir), e = sat((q - uSpot.y) / (uSpot.z - uSpot.y)); k *= e * e * e + .3 * e; } c += alb * k * sat((dot(N, l) + .25) / 1.25); }
  o = vec4(mix(fogAt(-V.y), c, exp(-fogD(dist) * uFogK) * vK), 1.);
}`;
const FAR = [58, 72], NEAR = 13, MID = 30, BARK = [.60, .58, .57];

export class Trees {
  /** list：[種類, x, y, z, 大小, 旋轉（度）, 傾斜（度）, 傾斜方向（度）] */
  constructor(e, list, phys) { this.e = e; this.list = list; this.phys = phys; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.t = []; this.live = []; this.m = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.eye = new THREE.Vector3(1e9, 0, 0); }
  async load(base = 'assets/trees/dead') {
    const [head, buf] = await Promise.all([fetch(base + '.json').then(r => r.json()), fetchBin(base + '.bin.gz')]), S = this.e.S, T = this.e.tex, n = this.list.length; this.head = head;
    const u = { ...S, uPix: { value: 360 }, tBark: { value: T.get('l4_bark', { srgb: true }) }, tBarkN: { value: T.get('l4_bark_n') } }; this.uPix = u.uPix;
    const mat = (near, h) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: { ...u, uTint: { value: new THREE.Vector3(...(h.tint || [1, 1, 1])) }, uCut: { value: new THREE.Vector2(...(h.far || FAR)) } }, side: THREE.DoubleSide, defines: near ? { NEAR: 1 } : {} }), big = [mat(true, { tint: BARK }), mat(false, { tint: BARK })];
    this.sets = head.map((h, v) => { const M = h.far ? [mat(false, h), mat(false, h)] : big; return h.lod.map((l, k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, l.p, l.nv * 4), 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, l.n, l.nv * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, l.u, l.nv * 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, l.i, l.ni), 1)); const c = Math.max(1, this.list.filter(t => t[0] === v).length), o = new THREE.InstancedMesh(g, M[k ? 1 : 0], c); o.frustumCulled = false; o.count = 0; o.renderOrder = 34; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.name = `tree${v}/${k}`; this.root.add(o); return o; }); });
    const D = Math.PI / 180, q = new THREE.Quaternion(), r = new THREE.Quaternion(), ax = new THREE.Vector3(); this.t = this.list.map(([v, x, y, z, s, yaw, tilt = 0, dir = 0]) => { q.setFromAxisAngle(ax.set(0, 1, 0), yaw * D); if (tilt) q.premultiply(r.setFromAxisAngle(ax.set(Math.cos(dir * D), 0, -Math.sin(dir * D)), tilt * D)); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)); return { v, x, y, z, s, m, m0: m.clone(), h: head[v].h * s, r: head[v].r * s, far: (head[v].far || FAR)[1], near: head[v].far ? 7 : NEAR, col: null, lie: Math.abs(tilt) > 45, down: false }; });
  }
  /** 依距離挑細節等級、剔除鏡頭外的樹；frustum 給 null 就全部畫（拍環境反射用）。 */
  update(cam, frustum) {
    const P = cam.position, c = this.sets.map(a => a.map(() => 0)), s = this.sph, z = this.e.q.w < 1200 ? .6 : 1; this.uPix.value = this.e.h / 2; let n = 0;   // 低畫質（手機）提早換成較粗的一級
    for (const t of this.t) { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d > t.far) continue; if (frustum) { s.center.set(t.m.elements[4] / t.s * t.h * .5 + t.x, t.y + t.m.elements[5] / t.s * t.h * .5, t.z + t.m.elements[6] / t.s * t.h * .5); s.radius = t.h * .5 + t.r * .6; if (!frustum.intersectsSphere(s)) continue; } const k = d < t.near * z ? 0 : d < (t.near < NEAR ? 16 : MID) * z ? 1 : 2, o = this.sets[t.v][k]; o.instanceMatrix.array.set(t.m.elements, c[t.v][k]++ * 16); n++; }
    this.sets.forEach((a, v) => a.forEach((o, k) => { o.count = c[v][k]; o.visible = o.count > 0; if (o.count) { o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, o.count * 16); o.instanceMatrix.needsUpdate = true; } })); this.shown = n;
  }
  /** 子彈打樹幹：每棵取中心線當一串粗細不同的線段，回傳最近的命中。 */
  raycast(o, d, max) {
    let best = max, hit = null; const a = new THREE.Vector3(), b = new THREE.Vector3(), l2 = d.x * d.x + d.z * d.z;
    for (const t of this.t) {
      if (!this.head[t.v].axis.length) continue; if (!t.lie && !t.down) { const dx = t.x - o.x, dz = t.z - o.z, k = l2 > 1e-6 ? Math.max(0, (dx * d.x + dz * d.z) / l2) : 0; if (Math.hypot(dx - d.x * k, dz - d.z * k) > 1.1 * t.s) continue; }
      const A = this.head[t.v].axis; for (let i = 0; i < A.length - 1; i++) { a.set(A[i][0], A[i][1], A[i][2]).applyMatrix4(t.m); b.set(A[i + 1][0], A[i + 1][1], A[i + 1][2]).applyMatrix4(t.m); const h = segment(o, d, a, b, (A[i][3] + A[i + 1][3]) * .5 * t.s); if (h && h.t < best) { best = h.t; hit = h; hit.tree = t; } }
    }
    return hit && { dist: hit.t, point: o.clone().addScaledVector(d, hit.t), normal: hit.n, surf: 'wood', decal: true, tree: hit.tree };
  }
  /** 砲彈炸到樹根、坦克撞上去：往 (dx, dz) 方向倒。 */
  fell(t, dx, dz) { if (t.down || t.lie) return false; const l = Math.hypot(dx, dz) || 1; t.down = true; t.ax = new THREE.Vector3(dz / l, 0, -dx / l); t.k = 0; t.w = .22; t.end = 1.46 + Math.random() * .06; t.dir = [dx / l, dz / l]; if (t.col) { this.phys?.removeStatic(t.col); t.col = null; } this.live.push(t); return true; }
  blast(p, r, on) { for (const t of this.t) { if (t.far < 50) continue; const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz); if (d < r && this.fell(t, dx + (Math.random() - .5) * d, dz + (Math.random() - .5) * d)) on?.(t); } }
  tick(dt, onLand) { for (let i = this.live.length; i--;) { const t = this.live[i]; t.w += Math.sin(Math.max(t.k, .10)) * 1.75 * dt; t.k += t.w * dt; if (t.k >= t.end) { t.k = t.end; if (t.w > .5) { onLand?.(t); t.w *= -.10; } else { this.live.splice(i, 1); } } const q = this.m.makeRotationAxis(t.ax, t.k); t.m.copy(t.m0).setPosition(0, 0, 0).premultiply(q).setPosition(t.x, t.y, t.z); } }
  reset() { this.live.length = 0; for (const t of this.t) if (t.down) { t.down = false; t.m.copy(t.m0); if (t.def && this.phys) t.col = this.phys.addStaticBox(t.def); } }
  dispose() { for (const a of this.sets) for (const o of a) { o.geometry.dispose(); o.dispose(); } this.root.removeFromParent(); }
}
/** 射線與膠囊側面（近似成有限長圓柱）。 */
const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3();
function segment(o, d, a, b, r) {
  _u.subVectors(b, a); const L = _u.length(); if (L < 1e-5) return null; _u.multiplyScalar(1 / L); _w.subVectors(o, a); const du = d.dot(_u), wu = _w.dot(_u), A = 1 - du * du, B = _w.dot(d) - wu * du, C = _w.lengthSq() - wu * wu - r * r, q = B * B - A * C; if (q < 0 || A < 1e-7) return null; const t = (-B - Math.sqrt(q)) / A; if (t < .02) return null; const s = wu + t * du; if (s < 0 || s > L) return null;
  _p.copy(o).addScaledVector(d, t).sub(a).addScaledVector(_u, -s); return { t, n: _p.clone().normalize() };
}
