// 多頭蛇：放在準星指的地上，三顆頭自己找看得到的敵人吐東西，12 秒後消失。火濺射、毒持續扣血、冰拖慢、電會跳到旁邊的人。自己放的不會傷到自己；同時只有一條。
// 多人時每個人的畫面都跑同一條：傷害由放的人算，對戰時由被打到的人自己算（跟隕石一樣）。
import * as THREE from 'three';
import { HEAD } from '../core/glsl.js';
import { discGeo } from './meteor.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const PUFF = 0, GLOW = 14, FIRE = 15;
/** cool 冷卻、life 待多久、every 每顆頭隔幾秒吐一次（秒）；range 最遠放多遠、see 打得到多遠、R 地上那圈的半徑（公尺） */
export const HYDRA = { cool: 16, life: 12, every: 1.15, range: 16, see: 14, R: 1.05, foe: .3 };
/** 傷害事件的記號（見 combat.wound、ai.damage）：毒、火、冰、電 */
export const VENOM = 171, FLAME = 172, FROST = 173, SHOCK = 174, magic = b => b >= VENOM && b <= SHOCK;
/** ramp 暗、中、亮三個顏色；dmg 直接傷害；v 飛多快 */
export const KIND = [
  { id: 'fire', name: '火', text: '炸開會波及旁邊', code: FLAME, dmg: 34, v: 16, ramp: [[.62, .045, .002], [1, .17, .012], [1, .56, .13]], lamp: [1, .40, .10], snd: ['throw', .75], loop: ['fire_loop', 1, 1] },
  { id: 'venom', name: '毒', text: '沾到會一直扣血', code: VENOM, dmg: 14, v: 14, ramp: [[.012, .12, .004], [.10, .62, .02], [.68, 1, .22]], lamp: [.35, 1, .12], snd: ['grenade_bounce_soft', .7], loop: ['steam_loop', .5, .6] },
  { id: 'ice', name: '冰', text: '打中會變慢', code: FROST, dmg: 26, v: 21, ramp: [[.008, .05, .22], [.06, .36, .95], [.72, .93, 1]], lamp: [.30, .62, 1], snd: ['ceramic_break', 1.7], loop: ['wind_gust', .5, .7] },
  { id: 'volt', name: '電', text: '會跳到旁邊的人', code: SHOCK, dmg: 27, v: 0, ramp: [[.06, .008, .24], [.40, .12, 1], [.90, .80, 1]], lamp: [.62, .36, 1], snd: ['spark', 1], loop: ['lamp_buzz', 1.2, .8] },
];

const NOISE = /* glsl */`
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), f.x), mix(hash12(i + vec2(0., 1.)), hash12(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * .55 + vn(p * 2.1 + 7.3) * .29 + vn(p * 4.3 + 3.1) * .16; }
uniform vec3 uCam, uC0, uC1, uC2; uniform float uFogK, uK, uT, uSeed; uniform int uEl; float air(vec3 w) { return exp(-fogD(distance(w, uCam)) * uFogK); }
vec3 ramp(float k) { return k < .5 ? mix(uC0, uC1, smoothstep(0., .5, k)) : mix(uC1, uC2, smoothstep(.5, 1., k)); }`;
// 脖子是一條三次曲線，aU 是在曲線上的位置；頭（aP = 1）和下顎（aP = 2）跟著 uHead 轉
const BODY_VS = /* glsl */`precision highp float; in vec3 position, normal; in float aU, aP, aG; uniform mat4 viewMatrix, projectionMatrix; uniform mat4 uHead; uniform vec3 uP[4], uSide; uniform float uJaw, uT, uSeed, uPuff, uS; out vec3 vL, vW, vN; out vec2 vG;
void main() {
  vec3 l = position + normal * uPuff * (1. + .9 * sin(uT * 9. + position.y * 23. + aU * 31. + position.z * 19.)), w, n; float u = aU;
  if (aP > .5) { if (aP > 1.5) { float c = cos(uJaw), s = sin(uJaw); vec3 q = l - vec3(0., -.045, .0); l = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c) + vec3(0., -.045, 0.); } w = (uHead * vec4(l * uS, 1.)).xyz; n = mat3(uHead) * normal; vL = position + vec3(0., 0., 1.75); }
  else {
    float v = 1. - u; vec3 c = v * v * v * uP[0] + 3. * v * v * u * uP[1] + 3. * v * u * u * uP[2] + u * u * u * uP[3], t = normalize(3. * v * v * (uP[1] - uP[0]) + 6. * v * u * (uP[2] - uP[1]) + 3. * u * u * (uP[3] - uP[2]) + 1e-5), s = normalize(uSide - t * dot(uSide, t)), b = cross(t, s);
    c += s * sin(u * 8. - uT * 4.2 + uSeed) * .045 * u * v * 4.; w = c + (s * l.x + b * l.y) * uS; n = s * normal.x + b * normal.y + t * normal.z; vL = vec3(position.xy, u * 1.75);
  }
  vG = vec2(aG, u); vW = w; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
const BODY_FS = /* glsl */`${HEAD}${NOISE}
in vec3 vL, vW, vN; in vec2 vG; out vec4 o; uniform float uLive, uHot, uShell; uniform vec3 uAmb;
void main() {
  vec3 N = normalize(vN), E = normalize(uCam - vW); if (dot(N, E) < 0.) N = -N; float ne = max(dot(N, E), 0.), fres = pow(1. - ne, 2.), a = atan(vL.y, vL.x), flow = uEl == 2 ? .25 : uEl == 1 ? .7 : 1.7;
  float n = fbm(vec2(a * 1.6 + uSeed, vL.z * 5. - uT * flow)), n2 = fbm(vec2(vL.x * 16. + vL.y * 11. + uSeed, vL.z * 13. - uT * flow * 1.8)), gone = 1. - uLive + (fbm(vL.xz * 9. + vL.y * 7. + uSeed) - .5) * .5;
  float foot = smoothstep(.0, .16, vG.y + (n - .5) * .22); if (uShell < .5 && (gone > .72 || foot < .35)) discard; vec3 c; float al = 1.;
  if (uShell < .5) {
    vec2 q = vec2(a * 3.5, vL.z * 27.); q.x += .5 * mod(floor(q.y), 2.); vec2 g = fract(q) - .5; float cell = hash12(floor(q) + uSeed), rim = smoothstep(.30, .52, length(g * vec2(1., .8) + vec2(0., .12))), belly = smoothstep(-.2, -.8, sin(a));
    float k = .16 + .42 * n2 * n + .30 * fres + (uEl == 0 ? -.05 : .24) * rim * (.4 + n) + .10 * belly + (uEl == 0 ? .05 : .12) * cell * (1. - rim);
    if (uEl == 0) { float fl = fbm(vec2(a * 1.6 + uSeed * 3. + .5 * sin(vL.z * 7. - uT * 5.), vL.z * 3.6 - uT * 3.2)), li = fbm(vec2(a * 3.4 - uSeed, vL.z * 8. - uT * 6.)); k = .30 + .22 * fres + .75 * smoothstep(.36, .80, fl * .65 + li * .42) - .10 * rim; }
    if (uEl == 1) k += .22 * smoothstep(.60, .70, n2) * (1. - rim) - .06;
    if (uEl == 2) { vec3 F = normalize(cross(dFdx(vW), dFdy(vW))); float gl = pow(abs(dot(reflect(-E, normalize(F + (hash12(floor(vL.xz * 26.)) - .5) * .7)), normalize(vec3(.3, .8, .4)))), 10.); k += .55 * gl + .16 * fres - .05; }
    if (uEl == 3) { float z = floor(uT * 16.), r = fbm(vec2(a * 1.3 + hash12(vec2(z, 1.)) * 7., vL.z * 4.5 + hash12(vec2(z, 2.)) * 9.)); k += 1.1 * pow(1. - abs(2. * r - 1.), 22.) - .04; }
    k = clamp(k + .18 * uHot * vG.y, 0., 1.); c = ramp(k) * (.22 + 2.7 * k * k * k + .5 * fres); c += uC1 * uAmb * .25 * (.5 + .5 * N.y);
    if (vG.x > .5) { float h = vG.x > 1.5 ? .25 + 1.6 * uHot : 1.; c = mix(uC2, vec3(1.), .4) * h * 4.6; }
    c += uC2 * smoothstep(.12, 0., abs(gone - .64)) * 2.5 * step(uLive, .98);
  } else {
    float w = fbm(vec2(a * 2.1 + uSeed * 2., vL.z * 4.2 - uT * (flow * 1.9 + .3))), body = pow(ne, .8) * smoothstep(1., .25, gone); al = smoothstep(.50 - .10 * uHot, .86, w + .18 * n2) * body * (uEl == 0 ? .95 : uEl == 1 ? .42 : uEl == 2 ? .34 : .5) * smoothstep(-.05, .12, vG.y); if (al < .004) discard; c = ramp(.42 + .5 * al) * al * (uEl == 0 ? 3.1 : 1.7); al *= .22;
  }
  float f = air(vW); o = vec4(c * uK * f, uShell < .5 ? 1. : al * f);
}`;
// 腳下那一圈：地面裂開，火（毒、冰、電）從裡面冒出來
const POOL_VS = /* glsl */`precision highp float; in vec3 position; in vec3 aP; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP; out vec3 vW; void main() { vP = aP; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const POOL_FS = /* glsl */`${HEAD}${NOISE}
in vec3 vP; in vec3 vW; out vec4 o; uniform float uLive;
void main() {
  float r = length(vP.xy); if (r > vP.z) discard; float a = atan(vP.y, vP.x), edge = smoothstep(vP.z, vP.z - .08, r), L = uLive, n = fbm(vP.xy * 3.3 + uSeed), sw = fbm(vec2(a * 1.27 + r * 2.6 - uT * .5 + (a < 0. ? 0. : 0.), r * 3. - uT * 1.1) + uSeed), R = r / max(L, .02);
  float cr = pow(1. - abs(2. * fbm(vP.xy * 4.2 + uSeed * 1.3) - 1.), 9.), core = smoothstep(1.05, .05, R + (n - .5) * .7), ring = smoothstep(.10, .0, abs(R - .97 + (n - .5) * .16)); float al = smoothstep(1.55, .5, R + (n - .5) * .7) * .86;
  float k = core * (.30 + .8 * n * sw * 1.8) + cr * smoothstep(1.35, .5, R) * .8 + ring * .30 * sw; if (uEl == 2) k += .28 * smoothstep(1.15, .7, R) * smoothstep(.45, .7, vn(vP.xy * 13. + uSeed)); if (uEl == 3) { float z = floor(uT * 14.); k += 1.3 * pow(1. - abs(2. * fbm(vP.xy * 2.4 + z * 3.7) - 1.), 26.) * smoothstep(1.7, .6, R); }
  k = clamp(k, 0., 1.) * L; float f = air(vW); o = vec4(ramp(k) * k * (.5 + 2.2 * k) * uK * f * edge, al * L * f * edge);
}`;

/** 一條脖子加一顆頭。脖子的點是（橫、背、0）＋曲線位置；頭的點以後腦為原點、+z 朝前 */
function creature() {
  const P = [], U = [], A = [], G = [], I = [], S = []; const put = (x, y, z, u, part, glow = 0) => { P.push(x, y, part ? z : u * 1.75); U.push(u); A.push(part); G.push(glow); S.push(part ? z : 0); return U.length - 1; };
  const skin = (rows, n, wrap = true) => { for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (wrap ? n : n - 1); j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; I.push(a, b, c, b, d, c); } };
  const NK = 16, rows = []; for (let i = 0; i <= 46; i++) { const u = i / 46, r = (.066 + .074 * (1 - u) ** 1.5 + .012 * u ** 6) * (1 + .035 * Math.cos(u * 150)); rows.push(Array.from({ length: NK }, (_, j) => { const a = j / NK * 6.2832; return put(Math.cos(a) * r, Math.sin(a) * r * 1.08, 0, u, 0); })); } skin(rows, NK);
  // 背上的棘：一片一片往後倒
  for (let i = 0; i < 13; i++) { const u = .10 + i * .068, r = .064 + .074 * (1 - u) ** 1.5, h = .165 * (1 - .5 * u) * (i % 2 ? .72 : 1), w = .024, a = put(-w, r * .85, 0, u + .030, 0), b = put(w, r * .85, 0, u + .030, 0), c = put(w, r * .85, 0, u - .024, 0), d = put(-w, r * .85, 0, u - .024, 0), t = put(0, r + h, 0, u - .050, 0); I.push(a, b, t, b, c, t, c, d, t, d, a, t); }
  // 頭骨與下顎：一圈一圈的截面 [z, 半寬, 上緣, 下緣]
  const loft = (R, part, sq = .8) => { const n = 18, q = R.map(([z, w, t, b]) => Array.from({ length: n }, (_, j) => { const a = j / n * 6.2832, c = Math.cos(a), s = Math.sin(a), f = v => Math.sign(v) * Math.abs(v) ** sq; return put(f(c) * w, (t + b) / 2 + f(s) * (t - b) / 2, z, 1, part); })); skin(q, n); for (const [k, e] of [[0, R[0]], [q.length - 1, R[R.length - 1]]]) { const m = put(0, (e[2] + e[3]) / 2, e[0], 1, part); for (let j = 0; j < n; j++) I.push(q[k][j], q[k][(j + 1) % n], m); } };
  loft([[-.13, .070, .072, -.072], [-.08, .090, .100, -.080], [-.02, .112, .122, -.070], [.04, .118, .130, -.052], [.09, .108, .122, -.040], [.13, .086, .092, -.034], [.18, .070, .072, -.030], [.24, .060, .062, -.028], [.29, .057, .064, -.030], [.33, .050, .062, -.034], [.365, .034, .046, -.046], [.378, .010, .012, -.036]], 1);
  loft([[-.03, .080, -.040, -.092], [.05, .084, -.046, -.108], [.12, .070, -.046, -.098], [.20, .055, -.042, -.084], [.27, .048, -.042, -.080], [.315, .034, -.040, -.078], [.335, .010, -.046, -.066]], 2);
  // 角、頰刺、眉骨、鼻角、牙：順著一條彎線收尖的圓錐
  const horn = (a, b, c, r, part = 1, n = 7, m = 6) => { const Q = [a, b, c].map(p => V(...p)), rr = []; for (let i = 0; i <= m; i++) { const t = i / m, p = Q[0].clone().multiplyScalar((1 - t) ** 2).addScaledVector(Q[1], 2 * t * (1 - t)).addScaledVector(Q[2], t * t), d = Q[1].clone().sub(Q[0]).multiplyScalar(1 - t).addScaledVector(Q[2].clone().sub(Q[1]), t).normalize(), s = V().crossVectors(d, Math.abs(d.x) > .8 ? UP : V(1, 0, 0)).normalize(), e = V().crossVectors(d, s), w = r * (1 - t) ** .8 + .0008; rr.push(Array.from({ length: n }, (_, j) => { const k = j / n * 6.2832; return put(p.x + (s.x * Math.cos(k) + e.x * Math.sin(k)) * w, p.y + (s.y * Math.cos(k) + e.y * Math.sin(k)) * w, p.z + (s.z * Math.cos(k) + e.z * Math.sin(k)) * w, 1, part); })); } skin(rr, n); };
  for (const x of [-1, 1]) {
    const H = [[[.060, .100, -.02], [.100, .230, -.10], [.150, .270, -.36]], [[.092, .070, -.04], [.190, .130, -.10], [.250, .130, -.31]], [[.100, .010, -.04], [.190, .010, -.08], [.235, -.030, -.25]], [[.082, -.060, -.03], [.140, -.110, -.06], [.170, -.150, -.19]]].map(q => q.map(([a, b, c]) => [a * x, b, c]));
    horn(...H[0], .034); horn(...H[1], .025); horn(...H[2], .020); horn(...H[3], .016); horn([.095 * x, .100, .10], [.120 * x, .150, .05], [.115 * x, .165, -.05], .020); horn([.030 * x, .056, .31], [.040 * x, .090, .30], [.036 * x, .105, .26], .012);
    // 角之間的膜
    for (let k = 0; k < 3; k++) { const at = (q, t) => V(...q[0]).multiplyScalar((1 - t) ** 2).addScaledVector(V(...q[1]), 2 * t * (1 - t)).addScaledVector(V(...q[2]), t * t), M = 6, r0 = []; for (let i = 0; i <= M; i++) { const t = i / M * .84, a = at(H[k], t), b = at(H[k + 1], t), row = []; for (let j = 0; j <= 4; j++) { const v = j / 4, p = a.clone().lerp(b, v); p.z += Math.sin(v * 3.1416) * .09 * t; row.push(put(p.x, p.y, p.z, 1, 1)); } r0.push(row); } skin(r0, 5, false); }
    for (let i = 0; i < 6; i++) { const z = .14 + i * .040, w = .068 - i * .0062, l = i === 4 ? .062 : .034 + (i % 2) * .008; horn([w * x, -.022, z], [w * x * 1.02, -.022 - l * .6, z + .006], [w * x * .92, -.022 - l, z - .004], .0085, 1, 5, 3); if (i < 5) horn([(w - .012) * x, -.048, z - .012], [(w - .010) * x, -.030, z - .008], [(w - .014) * x, -.014, z - .010], .0075, 2, 5, 3); }
    const eye = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * 3.1416; eye.push(Array.from({ length: 8 }, (_, j) => { const a = j / 8 * 6.2832; return put(x * (.092 + Math.sin(t) * Math.cos(a) * .017), .072 + Math.sin(t) * Math.sin(a) * .013, .098 + Math.cos(t) * .028, 1, 1, 1); })); } skin(eye, 8);
  }
  for (let i = 0; i < 4; i++) horn([0, .120 - i * .002, .05 - i * .045], [0, .180, .03 - i * .05], [0, .215 - i * .012, -.05 - i * .055], .018);
  const mouth = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * 3.1416; mouth.push(Array.from({ length: 8 }, (_, j) => { const a = j / 8 * 6.2832; return put(Math.sin(t) * Math.cos(a) * .046, -.040 + Math.sin(t) * Math.sin(a) * .010, .12 + Math.cos(t) * .10, 1, 1, 2); })); } skin(mouth, 8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); for (let i = 0; i < S.length; i++) P[i * 3 + 2] = S[i]; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 1)); g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 1)); g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 1)); return g;
}

export class Hydra {
  constructor(g) { this.g = g; this.cd = 0; this.live = []; this.spare = []; this.shots = []; this.arcs = []; this.sick = new Map(); }
  get wait() { return this.cd / HYDRA.cool; }
  get kind() { return KIND[this.g.settings.hydra] ? this.g.settings.hydra : 0; }
  reset() { this.cd = 0; this.key = null; this.clear(); }
  clear() { for (const s of this.live) this.stow(s); this.live.length = this.shots.length = this.arcs.length = 0; this.sick.clear(); }
  next() { const g = this.g, k = g.settings.hydra = (this.kind + 1) % KIND.length; g.applySettings('hydra'); g.audio.play('fire_select'); g.hud.toast(`多頭蛇換成${KIND[k].name}：${KIND[k].text}`, 1.6); }
  /** 按一下放，按住換屬性（一直按著就一直換）。回傳這一格要不要放 */
  press(I, dt) {
    const now = performance.now(); if (I.press('hydra')) this.key = { t: 0, n: 0, at: now }; const k = this.key; if (!k) return false; if (now - k.at > 400) { this.key = null; return false; }   // 中間暫停過，這一下不算
    k.at = now; if (!I.held('hydra')) { this.key = null; return !k.n; } if ((k.t += dt) > .38) { k.t -= .62; k.n++; this.next(); } return false;
  }
  // ------------------------------------------------------------ 模型：用完收回來重複用
  build() {
    const { e } = this.g, S = e.S, base = () => ({ uCam: S.uCam, uFogK: S.uFogK, uFogN: S.uFogN, uK: S.uInvEv, uT: { value: 0 }, uSeed: { value: 0 }, uEl: { value: 0 }, uLive: { value: 1 }, uC0: { value: V() }, uC1: { value: V() }, uC2: { value: V() } }), mix = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const add = (geo, vertexShader, fragmentShader, uniforms, order, o = {}) => { const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, side: THREE.DoubleSide, ...o })); m.frustumCulled = false; m.visible = false; m.renderOrder = order; e.scene.add(m); return m; };
    this.geo ??= creature(); const heads = [0, 1, 2].map(() => { const u = { ...base(), uP: { value: [V(), V(), V(), V()] }, uSide: { value: V(1, 0, 0) }, uHead: { value: new THREE.Matrix4() }, uJaw: { value: 0 }, uS: { value: 1 }, uHot: { value: 0 }, uAmb: { value: V() } }; return { u, skin: add(this.geo, BODY_VS, BODY_FS, { ...u, uShell: { value: 0 }, uPuff: { value: 0 } }, 20), glow: add(this.geo, BODY_VS, BODY_FS, { ...u, uShell: { value: 1 }, uPuff: { value: .030 } }, 49, mix) }; });
    const pu = base(); return { heads, pu, pool: add(discGeo(), POOL_VS, POOL_FS, pu, 46, { ...mix, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }) };
  }
  show(m, on) { m.pool.visible = on; for (const h of m.heads) h.skin.visible = h.glow.visible = on; }
  stow(s) { this.show(s.m, false); this.spare.push(s.m); if (s.l) s.l.d = 0; for (const q of s.em || []) q.on = false; s.snd?.stop(.4); s.over = true; }
  paint(m, el, seed) { const K = KIND[el]; for (const u of [m.pu, ...m.heads.map(h => h.u)]) { u.uEl.value = el; u.uSeed.value = seed; ['uC0', 'uC1', 'uC2'].forEach((n, i) => u[n].value.set(...K.ramp[i])); } }
  /** 進關前先畫一次，第一次放才不會頓 */
  warm(at) { const s = this.make(at, 0, 0); s.t = 1; this.pose(s, .016); this.show(s.m, true); return () => this.stow(s); }
  make(p, yaw, el) {
    const M = this.g.combat.meteor, s = { m: this.spare.pop() || this.build(), p: p.clone(), yaw, el, K: KIND[el], R: HYDRA.R, t: 0, seed: rnd(40), look: 0 }; M.survey(s); M.lay(s.m.pool, s); this.paint(s.m, el, s.seed);
    s.heads = [0, 1, 2].map(i => ({ i, side: (i - 1), h: [1.42, 1.86, 1.58][i], yaw: yaw + (i - 1) * .5, pitch: 0, cd: .75 + i * HYDRA.every / 3, hot: 0, lunge: 0, jaw: .1, ph: rnd(6), at: V(), dir: V(0, 0, 1), tgt: null })); return s;
  }
  // ------------------------------------------------------------ 施放
  cast() { const { g } = this, p = g.player, el = this.kind, at = g.combat.meteor.aim(HYDRA.range); this.cd = HYDRA.cool; const yaw = Math.atan2(at.x - p.pos.x, at.z - p.pos.z), s = this.drop(at, yaw, el, { mine: true, by: g.match?.me }); g.match?.snaked(at, yaw, el); return s; }
  /** 在 p 放一條，yaw 是一開始面向的方向。同一個人只留最新的那條 */
  drop(p, yaw, el, { mine = false, by } = {}) {
    const { g } = this, { fx } = g; for (const q of this.live) if (q.by === by && q.mine === mine) q.t = Math.max(q.t, HYDRA.life); const s = Object.assign(this.make(p, yaw, el), { mine, by }), K = s.K, f = g.e.S.uInvEv.value;
    const amb = V(); g.level.ambient(V(p.x, p.y + 1, p.z), amb); for (const h of s.m.heads) h.u.uAmb.value.copy(amb); s.l = { p: V(p.x, p.y + 1.1, p.z), c: K.lamp, k: 0, r: 7, d: 1e9, t: 0, keep: true }; fx.lights.push(s.l); s.em = [];
    if (el === 0) for (let i = 0; i < 3; i++) { const a = yaw + i * 2.1, x = p.x + Math.sin(a) * .42, z = p.z + Math.cos(a) * .42; s.em.push(fx.emit('fire', V(x, g.nav.height(x, z), z), { r: .26, sec: HYDRA.life, tint: .34, dark: true, smoke: .12, far: 40, n: .7 })); }
    for (let i = 0; i < 22; i++) { const a = rnd(6.3), v = rnd(1.5, 4.5); fx.add({ x: p.x, y: p.y + .1, z: p.z, vx: Math.cos(a) * v, vy: rnd(1, 5), vz: Math.sin(a) * v, g: el === 3 ? 2 : 8, drag: 1, life: rnd(.4, .9), s0: .022, s1: .006, c: K.ramp[2].map(c => c * 26 * f), add: 1, f: GLOW, str: .02, soft: .02 }); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; fx.add({ x: p.x + Math.cos(a) * .3, y: p.y + .12, z: p.z + Math.sin(a) * .3, vx: Math.cos(a) * 2.6, vy: rnd(.3, 1.4), vz: Math.sin(a) * 2.6, drag: 3.6, life: rnd(.5, .9), s0: .28, s1: .8, ease: true, c: K.ramp[1].map(c => c * 3 * f), a: .5, add: .85, cool: .5, f: el === 0 ? FIRE : PUFF + (i % 6), w: rnd(-2, 2), soft: .3 }); }
    this.pose(s, .001); this.show(s.m, true); g.audio.play('rubble', { pos: s.p, gain: .8 }); g.audio.play('eye_on', { pos: s.p, gain: 1, rate: .5 }); g.audio.play('steam_burst', { pos: s.p, gain: .8, rate: .7, delay: .1 }); s.snd = g.audio.loop(K.loop[0], { pos: V(p.x, p.y + .8, p.z), gain: K.loop[1], rate: K.loop[2], fade: .3 }); this.live.push(s); return s;
  }
  // ------------------------------------------------------------ 每格
  update(dt) {
    this.cd = Math.max(0, this.cd - dt); const p = this.g.player; if (p.chill > 0) p.chill -= dt;
    for (let i = this.live.length; i--;) { const s = this.live[i]; s.t += dt; if (s.t > HYDRA.life + .7) { this.live.splice(i, 1); this.stow(s); continue; } if (s.t < HYDRA.life) this.think(s, dt); else { for (const q of s.em) q.on = false; s.snd?.stop(.5); s.snd = null; } this.pose(s, dt); this.shed(s, dt); }
    for (let i = this.shots.length; i--;) if (this.fly(this.shots[i], dt)) this.shots.splice(i, 1);
    for (let i = this.arcs.length; i--;) { const a = this.arcs[i]; if ((a.t -= dt) <= 0) this.arcs.splice(i, 1); else this.zap(a); } this.ail(dt);
  }
  /** 這條蛇能打的對象。對戰時，別人放的會來打我 */
  foes(s) { const { g } = this, L = g.dir.list.filter(f => !f.dead && !f.dormant && (s.mine || f.id === undefined || f.id !== s.by)); if (!s.mine && g.match?.duel && !g.player.dead) L.push(this.me ??= { me: true, get dead() { return g.player.dead; }, get pos() { return g.player.pos; }, get crouch() { return g.player.crouch; } }); return L; }
  chest(f, o = V()) { return o.set(f.pos.x, f.pos.y + (f.crouch > .5 ? .72 : 1.18), f.pos.z); }
  think(s, dt) {
    const { g } = this, W = g.world; if ((s.look -= dt) <= 0) {
      s.look = .2; const o = V(s.p.x, s.p.y + 1.6, s.p.z), c = V(), N = this.foes(s).map(f => [f, this.chest(f, c).distanceTo(o)]).filter(q => q[1] < HYDRA.see).sort((a, b) => a[1] - b[1]).slice(0, 8), S = []; for (const [f] of N) { if (W.sees(o, this.chest(f, c), .1)) S.push(f); if (S.length === 3) break; } for (const h of s.heads) h.tgt = S.length ? S[h.i % S.length] : null;
    }
    for (const h of s.heads) {
      const f = h.tgt && !h.tgt.dead ? h.tgt : null; let yaw = s.yaw + h.side * .75 + Math.sin(s.t * .9 + h.ph) * .5, pit = Math.sin(s.t * 1.3 + h.ph) * .16 - .05; if (f) { const c = this.chest(f); yaw = Math.atan2(c.x - h.at.x, c.z - h.at.z); pit = Math.atan2(c.y - h.at.y, Math.hypot(c.x - h.at.x, c.z - h.at.z)); }
      const e = turn(h.yaw, yaw); h.yaw += e * (1 - Math.exp(-7 * dt)); h.pitch = damp(h.pitch, clamp(pit, -1, .7), 7, dt); if (s.t < .5) continue; h.cd -= dt; if (!f) { h.cd = Math.max(h.cd, .3); continue; } if (h.cd <= 0 && Math.abs(e) < .35) { h.cd = HYDRA.every * rnd(.92, 1.08); this.spit(s, h, f); }
    }
  }
  /** 擺姿勢：從地裡竄出來、張口前往後縮、吐的時候往前衝 */
  pose(s, dt) {
    const T = s.t, x = clamp(T / .55, 0, 1), up = 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2, out = clamp((T - HYDRA.life) / .6, 0, 1), live = clamp(T / .3, 0, 1) * (1 - out), grow = Math.max(.02, up) * (1 - out * .35); s.m.pu.uT.value = T; s.m.pu.uLive.value = clamp(T / .35, 0, 1) * (1 - out); if (s.l) s.l.k = (1.7 + .5 * Math.sin(T * 17) * Math.sin(T * 11)) * live * this.g.e.S.uInvEv.value;
    s.heads.forEach((h, i) => {
      const u = s.m.heads[i].u, P = u.uP.value, wind = clamp((.30 - h.cd) / .30, 0, 1) * (h.tgt ? 1 : 0), a = s.yaw + h.side * 1.15 + (i === 1 ? 3.14 : 0), ox = Math.sin(a), oz = Math.cos(a), F = V(Math.sin(h.yaw), 0, Math.cos(h.yaw)), D = h.dir.set(Math.sin(h.yaw) * Math.cos(h.pitch), Math.sin(h.pitch), Math.cos(h.yaw) * Math.cos(h.pitch)), H = h.h * grow, sw = Math.sin(T * 1.6 + h.ph) * .07, sv = Math.sin(T * 2.1 + h.ph * 2) * .05;
      h.lunge = damp(h.lunge, 0, 5, dt); h.hot = damp(h.hot, wind, wind > h.hot ? 14 : 5, dt); h.jaw = damp(h.jaw, wind > 0 || h.lunge > .15 ? .62 : .10 + .05 * Math.sin(T * 3 + h.ph), 16, dt); const push = h.lunge * .42 - h.hot * .16;
      P[0].set(s.p.x + ox * .20, s.p.y - .10, s.p.z + oz * .20); P[1].copy(P[0]).addScaledVector(F, .34).addScaledVector(UP, H * .42); P[1].x += ox * .42; P[1].z += oz * .42; P[2].copy(P[0]).addScaledVector(F, -.78 - h.hot * .12).addScaledVector(UP, H * 1.46 + sv); P[2].x += ox * .50 + oz * sw; P[2].z += oz * .50 - ox * sw;
      P[3].copy(P[0]).addScaledVector(F, .40).addScaledVector(D, push).addScaledVector(UP, H * .94 + sv); P[3].x += ox * .52 + oz * sw * 1.6; P[3].z += oz * .52 - ox * sw * 1.6; const S = V().crossVectors(UP, D).normalize(), B = V().crossVectors(D, S), z = 1.32 * (.55 + .45 * Math.min(1, grow)); u.uSide.value.copy(S); h.at.copy(P[3]); u.uHead.value.makeBasis(S, B, D).setPosition(P[3].x + D.x * .09, P[3].y + D.y * .09, P[3].z + D.z * .09); u.uJaw.value = h.jaw; u.uHot.value = Math.max(h.hot, h.lunge); u.uT.value = T; u.uLive.value = live; u.uS.value = z;
    });
  }
  curve(P, u) { const v = 1 - u; return V().addScaledVector(P[0], v * v * v).addScaledVector(P[1], 3 * v * v * u).addScaledVector(P[2], 3 * v * u * u).addScaledVector(P[3], u * u * u); }
  mouth(h) { return h.at.clone().addScaledVector(h.dir, .46); }
  /** 身上掉下來的東西：火舌、毒液、冷霧、電弧 */
  shed(s, dt) {
    const { fx, e } = this.g, f = e.S.uInvEv.value, R = s.K.ramp, few = fx.max < 400 ? .45 : 1; if (s.t > HYDRA.life + .3) return;
    s.m.heads.forEach((m, i) => {
      const P = m.u.uP.value, h = s.heads[i]; if (Math.random() < dt * [44, 9, 9, 12][s.el] * few) { const u = Math.random() ** .7, q = this.curve(P, u), j = () => rnd(-.08, .08);
        if (s.el === 0) fx.add({ x: q.x + j(), y: q.y + j(), z: q.z + j(), vy: rnd(.5, 1.3), drag: 1, life: rnd(.25, .5), s0: rnd(.14, .27), s1: .05, c: [4.4 * f, 1.15 * f, .13 * f], a: .5, add: .92, cool: .6, f: FIRE, w: rnd(-2, 2), soft: .1 });
        else if (s.el === 1) fx.add({ x: q.x + j(), y: q.y - .06, z: q.z + j(), g: 7, life: rnd(.4, .8), s0: .020, s1: .012, c: R[2].map(c => c * 3 * f), add: .4, f: GLOW, str: .02, soft: .02 });
        else if (s.el === 2) fx.add({ x: q.x + j(), y: q.y, z: q.z + j(), vy: -.35, drag: 1, life: rnd(.8, 1.5), s0: .10, s1: .42, ease: true, c: [.42, .62, .85], a: .13, lit: 1, f: PUFF + (Math.random() * 6 | 0), w: rnd(-.5, .5), soft: .3, fin: .2 });
        else fx.add({ x: q.x, y: q.y, z: q.z, vx: rnd(-2, 2), vy: rnd(-1, 2.4), vz: rnd(-2, 2), g: 6, life: rnd(.12, .35), s0: .014, s1: .004, c: R[2].map(c => c * 24 * f), add: 1, f: GLOW, str: .03, soft: .02 }); }
      if (h.hot > .25 && Math.random() < dt * 40 * few) { const q = this.mouth(h), a = rnd(6.3), b = V(Math.cos(a), rnd(-1, 1), Math.sin(a)).multiplyScalar(.3); fx.add({ x: q.x + b.x, y: q.y + b.y, z: q.z + b.z, vx: -b.x * 5, vy: -b.y * 5, vz: -b.z * 5, life: .18, s0: .016, s1: .03, c: R[2].map(c => c * 22 * f), add: 1, f: GLOW, str: .02, soft: .02 }); }
    });
    if (s.el === 1 && Math.random() < dt * 7 * few) { const a = rnd(6.3), r = rnd(.9); fx.add({ x: s.p.x + Math.cos(a) * r, y: s.p.y + .1, z: s.p.z + Math.sin(a) * r, vy: rnd(.2, .5), drag: .5, life: rnd(1, 1.8), s0: .16, s1: .6, ease: true, c: [.16, .42, .06], a: .22, lit: 1, f: PUFF + (Math.random() * 6 | 0), w: rnd(-.6, .6), soft: .3, fin: .2 }); }
    if (s.el === 3 && s.t > .5 && Math.random() < dt * 5) { const i = Math.random() * 3 | 0, a = s.heads[i], b = s.heads[(i + 1) % 3]; this.arcs.push({ a: a.at.clone(), b: b.at.clone(), t: .09, w: .010, k: .7 }); }
  }
  // ------------------------------------------------------------ 吐出來的東西
  spit(s, h, f) {
    const { g } = this, K = s.K, o = this.mouth(h), I = g.e.S.uInvEv.value; h.lunge = 1; g.audio.play(K.snd[0], { pos: o, gain: 1.1, rate: K.snd[1] * rnd(.92, 1.08) }); if (s.el === 0) g.audio.play('steam_burst', { pos: o, gain: .35, rate: 1.7 }); g.fx.light(o, K.lamp, 9 * I, 6, .12); if (!g.world.sees(h.at, o, .02)) o.copy(h.at);
    if (s.el === 3) return this.bolt(s, o, f); this.shots.push({ s, el: s.el, at: o, was: o.clone(), d: this.chest(f).sub(o).normalize(), f, t: 0, r: rnd(6.3) });
  }
  /** 飛行中：稍微追一下目標；碰到人或牆就結束（回傳 true） */
  fly(q, dt) {
    const { g } = this, { fx } = g, K = KIND[q.el], I = g.e.S.uInvEv.value, R = K.ramp, few = fx.max < 400; q.t += dt; if (q.t > 1.6) return true; if (!q.f.dead) { const to = this.chest(q.f).sub(q.at).normalize(); q.d.lerp(to, 1 - Math.exp(-6 * dt)).normalize(); } q.was.copy(q.at); const L = K.v * dt;
    let near = null, nd = .55; for (const f of this.foes(q.s)) { const c = this.chest(f), k = clamp(c.clone().sub(q.at).dot(q.d), 0, L), p = q.at.clone().addScaledVector(q.d, k), dx = Math.hypot(p.x - c.x, p.z - c.z), dy = Math.max(0, Math.abs(p.y - c.y) - .5), d = Math.hypot(dx, dy); if (d < nd) { nd = d; near = f; } }
    const w = g.world.cast(q.at, q.d, L + .05, false); if (near) { this.strike(q, near, this.chest(near).addScaledVector(q.d, -.22)); return true; } if (w) { this.strike(q, null, q.at.clone().addScaledVector(q.d, Math.max(0, w.dist - .06))); return true; } q.at.addScaledVector(q.d, L);
    const n = few ? 2 : 4; for (let i = 0; i < n; i++) { const p = V().lerpVectors(q.was, q.at, (i + rnd()) / n), j = () => rnd(-.03, .03);
      if (q.el === 0) fx.add({ x: p.x + j(), y: p.y + j(), z: p.z + j(), vx: q.d.x * 3, vy: q.d.y * 3 + .4, vz: q.d.z * 3, drag: 3, life: rnd(.12, .28), s0: .22, s1: .06, c: i % 2 ? [5.5 * I, 1.5 * I, .2 * I] : [9 * I, 3.8 * I, .9 * I], a: .65, add: .9, cool: .6, f: FIRE, w: rnd(-4, 4), soft: .1 });
      else if (q.el === 1) fx.add({ x: p.x + j(), y: p.y + j(), z: p.z + j(), vy: -.4, drag: 1, life: rnd(.18, .38), s0: .13, s1: .05, c: [R[1][0] * 2.4 * I, R[1][1] * 2.4 * I, R[1][2] * 2.4 * I], a: .75, add: .45, f: PUFF + (Math.random() * 6 | 0), w: rnd(-3, 3), soft: .1 });
      else fx.add({ x: p.x + j(), y: p.y + j(), z: p.z + j(), vx: q.d.x * 4 + rnd(-.5, .5), vy: q.d.y * 4 + rnd(-.5, .5), vz: q.d.z * 4 + rnd(-.5, .5), drag: 2, life: rnd(.14, .30), s0: .020, s1: .006, c: R[2].map(c => c * 20 * I), add: 1, f: GLOW, str: .05, soft: .02 }); }
    const core = [.17, .14, .10][q.el]; fx.add({ x: q.at.x, y: q.at.y, z: q.at.z, vx: q.d.x * K.v, vy: q.d.y * K.v, vz: q.d.z * K.v, life: .05, s0: core, s1: core, c: R[2].map(c => c * (q.el === 1 ? 5 : 11) * I), a: .9, add: 1, f: GLOW, str: q.el === 2 ? .03 : .008, soft: .05 }); fx.light(q.at, K.lamp, 5 * I, 5, .04); return false;
  }
  /** 打中：畫面每個人都看得到，傷害只有該算的人算 */
  strike(q, f, at) {
    const { g } = this, { fx } = g, K = KIND[q.el], I = g.e.S.uInvEv.value, R = K.ramp, few = fx.max < 400; g.audio.play(['impact_dirt', 'impact_flesh', 'impact_glass'][q.el], { pos: at, gain: .9, rate: [.8, .8, 1.2][q.el] }); fx.light(at, K.lamp, 12 * I, 6, .14);
    if (q.el === 0) for (let i = 0; i < (few ? 5 : 9); i++) { const a = rnd(6.3), v = rnd(.5, 2.6); fx.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: rnd(-.5, 2.6), vz: Math.sin(a) * v, drag: 3, life: rnd(.22, .5), s0: .20, s1: rnd(.35, .6), ease: true, c: i % 3 ? [6 * I, 1.8 * I, .28 * I] : [11 * I, 4.8 * I, 1.3 * I], a: .75, add: .9, cool: .6, f: FIRE, w: rnd(-3, 3), soft: .2 }); }
    if (q.el === 1) for (let i = 0; i < (few ? 4 : 7); i++) { const a = rnd(6.3); fx.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * rnd(.8), vy: rnd(.1, .8), vz: Math.sin(a) * rnd(.8), drag: 1.6, life: rnd(.6, 1.2), s0: .15, s1: rnd(.4, .7), ease: true, c: [.22, .62, .07], a: .4, add: .15, lit: 1, f: PUFF + (i % 6), w: rnd(-1, 1), soft: .2, fin: .15 }); }
    if (q.el === 2) for (let i = 0; i < 4; i++) fx.add({ x: at.x, y: at.y, z: at.z, vx: rnd(-.7, .7), vy: rnd(-.2, .6), vz: rnd(-.7, .7), drag: 1.6, life: rnd(.5, .9), s0: .14, s1: .55, ease: true, c: [.6, .8, 1], a: .3, lit: 1, f: PUFF + i, w: rnd(-1, 1), soft: .2, fin: .15 });
    for (let i = 0, n = few ? 6 : 12; i < n; i++) { const a = rnd(6.3), v = rnd(1.5, 4.5); fx.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: rnd(0, 4), vz: Math.sin(a) * v, g: 9, drag: .6, life: rnd(.3, .7), s0: .018, s1: .006, c: R[2].map(c => c * (q.el === 1 ? 5 : 22) * I), add: 1, f: GLOW, str: .02, soft: .02 }); }
    if (f) this.hurt(q.s, f, K.dmg, q.d, at); if (q.el === 0) for (const o of this.foes(q.s)) if (o !== f && !o.dead) { const c = this.chest(o); if (c.distanceTo(at) < 1.7 && g.world.sees(at.clone().addScaledVector(q.d, -.1), c, .15)) this.hurt(q.s, o, K.dmg * .5, c.clone().sub(at).normalize(), c); }
  }
  /** 電：直接打到，再跳到附近兩個人 */
  bolt(s, o, f) {
    const { g } = this, W = g.world, hit = [f], to = this.chest(f); this.link(o, to); this.hurt(s, f, KIND[3].dmg, to.clone().sub(o).normalize(), to); let from = to; for (let n = 0; n < 2; n++) { let b = null, bd = 4.5; for (const q of this.foes(s)) { if (q.dead || hit.includes(q)) continue; const c = this.chest(q), d = c.distanceTo(from); if (d < bd && W.sees(from, c, .15)) { bd = d; b = q; } } if (!b) break; const c = this.chest(b); this.link(from, c); this.hurt(s, b, KIND[3].dmg * (n ? .4 : .65), c.clone().sub(from).normalize(), c); hit.push(b); from = c; }
  }
  link(a, b) { const { g } = this, { fx } = g, I = g.e.S.uInvEv.value; this.arcs.push({ a: a.clone(), b: b.clone(), t: .17, w: .022, k: 1 }); fx.light(b, KIND[3].lamp, 15 * I, 6, .12); g.audio.play('spark', { pos: b, gain: 1.1, rate: .8 }); for (let i = 0; i < 9; i++) { const t = rnd(6.3), v = rnd(1, 4); fx.add({ x: b.x, y: b.y, z: b.z, vx: Math.cos(t) * v, vy: rnd(-1, 3), vz: Math.sin(t) * v, g: 8, life: rnd(.15, .45), s0: .016, s1: .004, c: KIND[3].ramp[2].map(c => c * 26 * I), add: 1, f: GLOW, str: .03, soft: .02 }); } }
  /** 一道閃電：每格重新折一次 */
  zap(a) { const { fx, e } = this.g, I = e.S.uInvEv.value, L = a.a.distanceTo(a.b), n = clamp(Math.round(L / .55), 3, 12); let p = a.a.clone(); for (let i = 1; i <= n; i++) { const q = V().lerpVectors(a.a, a.b, i / n), j = i === n ? 0 : Math.min(.22, L * .06); q.x += rnd(-j, j); q.y += rnd(-j, j); q.z += rnd(-j, j); fx.beam(p, q, [.62 * 9 * I, .40 * 9 * I, 9 * I], a.w * rnd(.6, 1.3), a.k); if (a.k === 1 && Math.random() < .12) fx.beam(q, q.clone().add(V(rnd(-.4, .4), rnd(-.4, .3), rnd(-.4, .4))), [3 * I, 1.8 * I, 5 * I], a.w * .5, 1); p = q; } }
  hurt(s, f, n, d, at) {
    const { g } = this, K = s.K; if (f.me) { if (!s.mine) { g.hurt(n * HYDRA.foe * (g.match?.harm(s.by) ?? 1), s.p, 'burn', s.by); if (s.el === 2) g.player.chill = 1.6; if (s.el === 1) this.sick.set(f, { s, left: 6, t: this.sick.get(f)?.t ?? .5 }); } return; }
    if (s.el === 1 || s.el === 2) this.sick.set(f, { s, left: s.el === 1 ? 8 : 4, t: this.sick.get(f)?.t ?? (s.el === 1 ? .5 : .1) });   // 又被打中只延長，不重新計時，不然一直被打就一直扣不到
    if (s.mine) g.combat.wound(f, 'torso', n, d, at, true, K.code);
  }
  /** 中毒每半秒扣一次；中毒和結凍的人身上冒煙 */
  ail(dt) {
    const { g } = this, { fx } = g; for (const [f, q] of this.sick) { if (f.dead || q.left <= 0) { this.sick.delete(f); continue; } if ((q.t -= dt) > 0) continue; q.t += .5; q.left--; const c = this.chest(f), ice = q.s.el === 2;
      if (!f.me) for (let i = 0; i < 2; i++) fx.add({ x: c.x + rnd(-.2, .2), y: c.y + rnd(-.5, .4), z: c.z + rnd(-.2, .2), vy: ice ? -.3 : .5, drag: .8, life: rnd(.6, 1.1), s0: .12, s1: .36, ease: true, c: ice ? [.6, .82, 1] : [.22, .66, .06], a: .34, add: ice ? 0 : .15, lit: 1, f: PUFF + (Math.random() * 6 | 0), w: rnd(-1, 1), soft: .15, fin: .15 });
      if (ice) continue; if (f.me) g.hurt(8 * HYDRA.foe * (g.match?.harm(q.s.by) ?? 1), q.s.p, 'burn', q.s.by); else if (q.s.mine) g.combat.wound(f, 'torso', 8, V(rnd(-.3, .3), .9, rnd(-.3, .3)).normalize(), c, true, VENOM); }
  }
}
