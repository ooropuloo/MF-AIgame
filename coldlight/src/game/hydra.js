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
export const VENOM = 171, FLAME = 172, FROST = 173, SHOCK = 174, TORCH = 175, magic = b => b >= VENOM && b <= TORCH;   // TORCH：火焰槍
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
/** 頭的大小（公尺／模型單位）；眼睛、嘴角在模型上的位置 */
const HS = .96, EYE = [.130, .243, .523], HINGE = [.10, .325], LEN = 2.2, v3 = a => `vec3(${a.map(v => v.toFixed(4))})`;
// 脖子是一條三次曲線，aU 是在曲線上的位置；頭（aP ≥ 1）跟著 uHead 轉，aP 超過 1 的部分是下顎跟著動多少
const BODY_VS = /* glsl */`precision highp float; in vec3 position, normal; in float aU, aP, aG, aO; uniform mat4 viewMatrix, projectionMatrix; uniform mat4 uHead; uniform vec3 uP[4], uSide; uniform float uJaw, uT, uSeed, uPuff, uS; uniform int uEl; out vec3 vL, vW, vN, vM; out vec3 vG;
void main() {
  float u = aU, wob = uPuff * (1. + .9 * sin(uT * 9. + position.y * 23. + aU * 31. + position.z * 19.)); vec3 l = position, m = normal, w, n;
  if (aP > .5) {
    float g = (aP - 1.) * (.62 - uJaw) * .72, c = cos(g), s = sin(g); vec2 q = l.yz - vec2(${HINGE}), k = m.yz; l.yz = vec2(q.x * c + q.y * s, q.y * c - q.x * s) + vec2(${HINGE}); m.yz = vec2(k.x * c + k.y * s, k.y * c - k.x * s);
    l = l * ${HS.toFixed(2)} + m * wob; w = (uHead * vec4(l * uS, 1.)).xyz; n = mat3(uHead) * m; vL = position * ${HS.toFixed(2)} + vec3(0., 0., ${LEN});
  } else {
    float v = 1. - u; vec3 c = v * v * v * uP[0] + 3. * v * v * u * uP[1] + 3. * v * u * u * uP[2] + u * u * u * uP[3], t = normalize(3. * v * v * (uP[1] - uP[0]) + 6. * v * u * (uP[2] - uP[1]) + 3. * u * u * (uP[3] - uP[2]) + 1e-5), s = normalize(uSide - t * dot(uSide, t)), b = cross(t, s);
    c += s * sin(u * 7. - uT * 3.6 + uSeed) * .05 * u * v * 4.; l += m * wob; w = c + (s * l.x + b * l.y) * uS; n = s * m.x + b * m.y + t * m.z; vL = vec3(position.xy, u * ${LEN});
  }
  vG = vec3(aG, u, aO); vW = w; vN = n; vM = normal; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
// 身體本身就是那個元素：貼圖順著身體流，兩層疊起來有深度
const BODY_FS = /* glsl */`${HEAD}${NOISE}
in vec3 vL, vW, vN, vM; in vec3 vG; out vec4 o; uniform sampler2D uTex; uniform float uLive, uHot, uShell; uniform vec3 uAmb;
vec3 tx(vec2 p) { vec3 c = texture(uTex, p).rgb; return c * c; }
vec3 skin(vec2 k, float s, vec2 off, float fl) { return tx(vec2(k.x, (s - uT * fl) * k.y) + off); }
void main() {
  vec3 N = normalize(vN), E = normalize(uCam - vW); if (dot(N, E) < 0.) N = -N; bool head = vG.y > .999 && vL.z > ${(LEN - .4).toFixed(2)}; float kind = vG.x, gone = 1. - uLive + (fbm(vL.xz * 9. + vL.y * 7. + uSeed) - .5) * .5, ne = max(dot(N, E), 0.), fres = pow(1. - ne, 2.5);
  float foot = smoothstep(0., .14, vG.y + (fbm(vL.xy * 7. + uT * .3) - .5) * .22); float hz = vL.z - ${LEN.toFixed(1)}, join = hz * .76 + vL.y * .65; if (uShell < .5 ? gone > .72 || foot < .35 || (head && join < .02 + .13 * fbm(vec2(vL.y * 9. + uSeed, vL.x * 9. + uT * .4))) : kind > .5 && kind < 3.) discard;
  float fl = uEl == 0 ? 1.05 : uEl == 1 ? .28 : uEl == 2 ? .035 : .55, jump = uEl == 3 ? hash12(vec2(floor(uT * 11.), uSeed)) : 0.; vec2 wp = vec2(sin(vL.z * 6. + uT * 2.1 + uSeed), cos(vL.z * 5. - uT * 1.7)) * (uEl == 2 ? .0 : uEl == 3 ? .02 : .035);
  // 頭從側面和上面各貼一次，照朝向混起來；脖子繞一圈
  vec3 A, B; vec2 o1 = wp + vec2(uSeed * .37 + jump * .13, jump * .31), o2 = wp * .6 + vec2(uSeed * .71 + .4 + .16 * (1. - ne), .3 - jump * .2);
  if (head) { float t = smoothstep(.35, .75, abs(vM.y)); vec2 sd = vec2(vL.y * 2.2 - abs(vL.x) * .6, vL.z), tp = vec2(abs(vL.x) * 2.2 + .3, vL.z); A = mix(skin(vec2(sd.x * .8, 1.25), sd.y, o1, fl), skin(vec2(tp.x * .8, 1.25), tp.y, o1, fl), t); B = mix(skin(vec2(sd.x * .55, .9), sd.y, o2, fl * .7), skin(vec2(tp.x * .55, .9), tp.y, o2, fl * .7), t); }
  else { float a = atan(vL.y, vL.x) / 6.28319; vec2 ga = vec2(a, fract(a)); float ax = fwidth(ga.x) < fwidth(ga.y) + 1e-5 ? ga.x : ga.y; A = skin(vec2(ax, 1.05), vL.z, o1 + vec2(vL.z * .5, 0.), fl); B = skin(vec2(ax * 2., 1.7), vL.z, o2 + vec2(vL.z * .9, 0.), fl * .8); }
  float la = dot(A, vec3(.35, .45, .2)), lb = dot(B, vec3(.35, .45, .2)); vec3 c; float al = 1.;
  if (uShell < .5) {
    // 貼圖的亮紋當成凸起
    vec3 dx = dFdx(vW), dy = dFdy(vW), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1), hh = sqrt(la) * (uEl == 1 ? .016 : uEl == 2 ? .012 : .006) * (head ? .35 : 1.); vec3 gr = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2), M = normalize(abs(det) * N - gr * (1. - smoothstep(.004, .02, length(fwidth(vW)))) + 1e-9 * N), K = normalize(vec3(.38, .82, .42));
    float key = max(dot(M, K), 0.), rf = max(dot(reflect(-E, M), K), 0.), rf2 = max(dot(reflect(-E, M), normalize(vec3(-.7, .35, -.4))), 0.), hb = head ? smoothstep(.02, .30, hz) : 0., rel = mix(1., mix(.10, 1.15, smoothstep(.10, 1., vG.z)), hb), form = mix(mix(.45, 1.15, key), mix(.22, 1.25, key), hb); if (head) { float g = uEl == 3 ? .30 : .22; A = mix(A, uC1 * g + A * .35, .62 * hb); B = mix(B, uC1 * g * .8, .4 * hb); }
    if (uEl == 0) { if (ne < .10 + .34 * fbm(vec2(vL.x * 9. + vL.y * 7., vL.z * 6. - uT * 3.)) * (1. - la)) discard; c = (A * 1.9 + B * .9) * rel * (head ? form * 1.1 : mix(.75, 1.05, key)) + uC1 * (.04 + .45 * fres); c += vec3(1., .70, .28) * pow(la, 2.) * (head ? .8 : 1.3) * rel; }
    if (uEl == 1) { c = (A * 1.05 + B * .6) * mix(.35, 1.1, rel) * form + uC1 * (.05 + .75 * fres); c += vec3(.92, 1., .75) * (pow(rf, 42.) * 2.6 + pow(rf2, 20.) * .45 + smoothstep(.80, .84, vn(vL.xz * 46. + vL.y * 31. + uSeed)) * .10); }
    if (uEl == 2) { vec3 F = normalize(cross(dx, dy)); float gl = pow(abs(dot(reflect(-E, F), K)), 24.); c = (A * .95 + B * .55) * mix(.35, 1.1, rel) * form + uC1 * .05 + vec3(.55, .82, 1.) * fres * .9; c += vec3(.9, .97, 1.) * (pow(rf, 70.) * 3. + gl * .9 + pow(rf2, 26.) * .4); }
    if (uEl == 3) { float bolt = smoothstep(.30, .85, la) + .6 * smoothstep(.45, .9, lb); c = (A * .8 + B * .4) * mix(.4, 1.1, rel) * form + vec3(.74, .56, 1.) * bolt * (head ? .9 : 1.7) * (1. + .6 * jump) + uC1 * (.03 + .75 * fres); }
    if (kind > 3.5) { float t = kind - 4.; c = mix(c, mix(uC1, uC2, .6) * (.5 + 1.4 * key) + A, .35 + .5 * t); }
    else if (kind > 2.5) c = mix(uC1, uC2, .35 + .5 * key) * (.55 + .85 * key) * (uEl == 0 ? 1.5 : 1.) + mix(uC2, vec3(1.), .5) * pow(rf, 30.) * .8;
    else if (kind > 1.5) c = mix(uC1 * .45, mix(uC2, vec3(1.), .15), .04 + .7 * uHot) * (hz > .46 ? 1.3 + 2. * uHot : .55 + 4. * uHot) * (.5 + la);
    else if (kind > .5) { vec2 q = vec2(hz, vL.y) - vec2(${(EYE[2] * HS).toFixed(4)}, ${(EYE[1] * HS).toFixed(4)}); q = vec2(q.x * .94 - q.y * .34, q.x * .34 + q.y * .94); float r = length(q * vec2(1., 1.9)); c = mix(uC0 * .5, uC1 * 1.6, smoothstep(.052, .030, r)); c = mix(c, mix(uC2, vec3(1.), .25) * 4.2, smoothstep(.032, .012, r)); }
    c *= 1. + .5 * uHot * smoothstep(.75, 1., vG.y); c += uC1 * uAmb * .2; c += uC2 * smoothstep(.12, 0., abs(gone - .64)) * 2.5 * step(uLive, .98);
  } else {
    float body = pow(ne, .7) * smoothstep(1., .25, gone) * smoothstep(-.05, .12, vG.y) * (head ? .55 : 1.); al = smoothstep(.12, .75, la + .35 * lb) * body * (uEl == 0 ? .75 : uEl == 1 ? .18 : uEl == 2 ? .14 : .34); if (al < .004) discard; c = (A + uC1 * .3) * al * (uEl == 0 ? 2.6 : 1.7); al *= .22;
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

/** 頭（圖轉 3D 之後減面的模型）和四張元素貼圖，整個遊戲只讀一次。讀不到就只剩脖子，遊戲照跑 */
let files; const load = () => files ??= Promise.all([fetch('assets/fx/hydra_head.bin').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null), ...KIND.map(k => new THREE.TextureLoader().loadAsync(`assets/fx/hydra_${k.id}.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }).catch(() => null))]).then(([b, ...t]) => ({ b, t }));
/** 一條脖子加一顆頭。脖子的點是（橫、背、0）＋曲線位置；頭的點以接脖子的地方為原點、+z 朝前。aG：1 眼睛、2 嘴裡、3 牙、4～5 棘（根到尖） */
function creature(bin) {
  const P = [], Nn = [], U = [], A = [], G = [], O = [], I = [], TAU = 6.28319, put = (x, y, z, u, part, glow = 0) => { P.push(x, y, part ? z : u * LEN); U.push(u); A.push(part); G.push(glow); O.push(.8); return U.length - 1; };
  const skin = (rows, n) => { for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; I.push(a, b, c, b, d, c); } };
  const at = (K, x) => { let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1), e = t * t * (3 - 2 * t); return a.map((v, k) => v + (b[k] - v) * e); };
  const NECK = [[0, .235, .230], [.22, .190, .190], [.5, .166, .166], [.78, .168, .174], [1, .158, .176]], NK = 26, rows = [];
  for (let i = 0; i <= 64; i++) { const u = i / 64, [, w, h] = at(NECK, u); rows.push(Array.from({ length: NK }, (_, j) => { const a = j / NK * TAU, k = 1 + .045 * Math.sin(a * 3 + u * 17); return put(Math.cos(a) * w * k, Math.sin(a) * h * k, 0, u, 0); })); } skin(rows, NK);
  // 背上的棘：長短不一的元素碎片，往後掃
  const spine = (u, x, h, l) => { const [, w, top] = at(NECK, u), y0 = top * Math.sqrt(1 - (x / w) ** 2) - .02, R = []; for (let k = 0; k <= 6; k++) { const t = k / 6, f = (1 - t) ** .75, cu = u - (.10 * t + .16 * t * t) * h, y = y0 + h * (t - .30 * t * t), X = x * (1 + 1.6 * t * h), b = .11 * h; R.push([[0, l], [b, 0], [0, -l], [-b, 0]].map(([dx, du]) => put(X + dx * f, y, 0, cu + du * f, 0, 4 + t))); } skin(R, 4); };
  for (let i = 0; i < 17; i++) { const u = .10 + i * .053, k = [1, .62, .84, .55][i % 4] * (1 - .25 * u); spine(u, 0, .235 * k, .020); if (i % 2) for (const x of [-1, 1]) spine(u + .012, x * .085, .135 * k + .02, .013); }
  // 喉嚨裡的亮球、分岔的舌頭
  const ball = [[0, .115, .30], [.060, .032, .10]]; { const R = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * 3.1416; R.push(Array.from({ length: 10 }, (_, j) => { const a = j / 10 * TAU; return put(Math.sin(t) * Math.cos(a) * ball[1][0], ball[0][1] + Math.sin(t) * Math.sin(a) * ball[1][1], ball[0][2] + Math.cos(t) * ball[1][2], 1, 1, 2); })); } skin(R, 10); }
  const horn = (a, b, c, r) => { const Q = [a, b, c].map(p => V(...p)), R = []; for (let i = 0; i <= 8; i++) { const t = i / 8, p = Q[0].clone().multiplyScalar((1 - t) ** 2).addScaledVector(Q[1], 2 * t * (1 - t)).addScaledVector(Q[2], t * t), w = r * (1 - t) ** .6 + .001; R.push(Array.from({ length: 6 }, (_, j) => { const k = j / 6 * TAU; return put(p.x + Math.cos(k) * w, p.y + Math.sin(k) * w * .7, p.z, 1, 1.75, 2); })); } skin(R, 6); };
  for (const x of [-1, 1]) horn([.004 * x, .070, .36], [.004 * x, .030, .64], [.055 * x, -.07, .80], .014);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); Nn.push(...g.attributes.normal.array); const base = U.length;
  if (bin) { const [n, m] = new Uint32Array(bin, 0, 2), p = new Int16Array(bin, 8, n * 4), q = new Int8Array(bin, 8 + n * 8, n * 4), k = new Uint8Array(bin, 8 + n * 12, n * 4), ix = new Uint16Array(bin, 8 + n * 16, m); for (let i = 0; i < n; i++) { P.push(p[i * 4] / 32000, p[i * 4 + 1] / 32000, p[i * 4 + 2] / 32000); A.push(1 + Math.max(0, p[i * 4 + 3] / 32000)); Nn.push(q[i * 4] / 127, q[i * 4 + 1] / 127, q[i * 4 + 2] / 127); O.push(q[i * 4 + 3] / 127); G.push(k[i * 4]); U.push(1); } for (const i of ix) I.push(i + base); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(I); for (const [n, a] of [['aU', U], ['aP', A], ['aG', G], ['aO', O]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 1)); return g;
}

export class Hydra {
  constructor(g) { this.g = g; this.cd = 0; this.live = []; this.spare = []; this.shots = []; this.arcs = []; this.sick = new Map(); }
  /** 進關前先等模型和貼圖 */
  async ready() { this.art ??= await load(); }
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
    this.geo ??= creature(this.art?.b); const heads = [0, 1, 2].map(() => { const u = { ...base(), uP: { value: [V(), V(), V(), V()] }, uSide: { value: V(1, 0, 0) }, uHead: { value: new THREE.Matrix4() }, uJaw: { value: 0 }, uS: { value: 1 }, uHot: { value: 0 }, uAmb: { value: V() }, uTex: { value: null } }; return { u, skin: add(this.geo, BODY_VS, BODY_FS, { ...u, uShell: { value: 0 }, uPuff: { value: 0 } }, 20), glow: add(this.geo, BODY_VS, BODY_FS, { ...u, uShell: { value: 1 }, uPuff: { value: .030 } }, 49, mix) }; });
    const pu = base(); return { heads, pu, pool: add(discGeo(), POOL_VS, POOL_FS, pu, 46, { ...mix, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }) };
  }
  show(m, on) { m.pool.visible = on; for (const h of m.heads) h.skin.visible = h.glow.visible = on; }
  stow(s) { this.show(s.m, false); this.spare.push(s.m); if (s.l) s.l.d = 0; for (const q of s.em || []) q.on = false; s.snd?.stop(.4); s.over = true; }
  paint(m, el, seed) { const K = KIND[el]; for (const u of [m.pu, ...m.heads.map(h => h.u)]) { u.uEl.value = el; u.uSeed.value = seed; ['uC0', 'uC1', 'uC2'].forEach((n, i) => u[n].value.set(...K.ramp[i])); if (u.uTex) u.uTex.value = this.art?.t[el] ?? null; } }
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
  foes(s) { const { g } = this, M = g.match, L = (M?.split && !s.mine ? g.dir.mates.filter(f => M.side(f.id) !== M.side(s.by)) : g.dir.list).filter(f => !f.dead && !f.dormant && (s.mine || f.id === undefined || f.id !== s.by)); if (!s.mine && M?.duel && !M.ally(s.by) && !g.player.dead) L.push(this.me ??= { me: true, get dead() { return g.player.dead; }, get pos() { return g.player.pos; }, get crouch() { return g.player.crouch; } }); return L; }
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
      P[0].set(s.p.x + ox * .20, s.p.y - .10, s.p.z + oz * .20); P[1].copy(P[0]).addScaledVector(F, -.62 - h.hot * .10).addScaledVector(UP, H * .52); P[1].x += ox * .42; P[1].z += oz * .42; P[2].copy(P[0]).addScaledVector(F, -.62 - h.hot * .14).addScaledVector(D, push * .6).addScaledVector(UP, H * .74 + sv); P[2].x += ox * .50 + oz * sw; P[2].z += oz * .50 - ox * sw;
      P[3].copy(P[0]).addScaledVector(F, .02).addScaledVector(D, push).addScaledVector(UP, H * .94 + sv); P[3].x += ox * .52 + oz * sw * 1.6; P[3].z += oz * .52 - ox * sw * 1.6; const S = V().crossVectors(UP, D).normalize(), B = V().crossVectors(D, S), z = 1.0 * (.55 + .45 * Math.min(1, grow)); u.uSide.value.copy(S); h.at.copy(P[3]); u.uHead.value.makeBasis(S, B, D).setPosition(P[3].x - (D.x * .76 + B.x * .65) * .11, P[3].y - (D.y * .76 + B.y * .65) * .11, P[3].z - (D.z * .76 + B.z * .65) * .11); u.uJaw.value = h.jaw; u.uHot.value = Math.max(h.hot, h.lunge); u.uT.value = T; u.uLive.value = live; u.uS.value = z;
    });
  }
  curve(P, u) { const v = 1 - u; return V().addScaledVector(P[0], v * v * v).addScaledVector(P[1], 3 * v * v * u).addScaledVector(P[2], 3 * v * u * u).addScaledVector(P[3], u * u * u); }
  mouth(h) { return h.at.clone().addScaledVector(h.dir, .44); }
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
    if (s.el === 3 && s.t > .5 && Math.random() < dt * 5) { const i = Math.random() * 3 | 0, a = s.heads[i], b = s.heads[(i + 1) % 3]; this.arcs.push({ a: a.at.clone(), b: b.at.clone(), t: .10, w: .026, k: .8 }); }
    if (s.el === 3 && s.t > .4 && Math.random() < dt * 16 * few) { const m = s.m.heads[Math.random() * 3 | 0], u = rnd(.1, .7), q = this.curve(m.u.uP.value, u), w = this.curve(m.u.uP.value, Math.min(1, u + rnd(.15, .35))), j = () => rnd(-.3, .3); q.x += j() * .5; q.z += j() * .5; w.x += j(); w.y += rnd(.05, .25); w.z += j(); this.arcs.push({ a: q, b: w, t: .11, w: rnd(.014, .030), k: .8 }); }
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
  link(a, b) { const { g } = this, { fx } = g, I = g.e.S.uInvEv.value; this.arcs.push({ a: a.clone(), b: b.clone(), t: .20, w: .060, k: 1 }); fx.light(b, KIND[3].lamp, 15 * I, 6, .12); g.audio.play('spark', { pos: b, gain: 1.1, rate: .8 }); for (let i = 0; i < 9; i++) { const t = rnd(6.3), v = rnd(1, 4); fx.add({ x: b.x, y: b.y, z: b.z, vx: Math.cos(t) * v, vy: rnd(-1, 3), vz: Math.sin(t) * v, g: 8, life: rnd(.15, .45), s0: .016, s1: .004, c: KIND[3].ramp[2].map(c => c * 26 * I), add: 1, f: GLOW, str: .03, soft: .02 }); } }
  /** 一道閃電：每格重新折一次 */
  zap(a) {
    const { fx, e } = this.g, I = e.S.uInvEv.value, L = a.a.distanceTo(a.b), few = fx.max < 400 ? .6 : 1;
    if (!a.p || (a.n = (a.n || 0) + 1) % 3 === 0) { const n = clamp(Math.round(L / .24 * few), 4, 18), j = Math.min(.26, .05 + L * .06); a.p = Array.from({ length: n + 1 }, (_, i) => { const q = V().lerpVectors(a.a, a.b, i / n), k = i && i < n ? j * (i % 2 ? 1 : .55) : 0; return q.add(V(rnd(-k, k), rnd(-k, k), rnd(-k, k))); }); a.f = []; if (a.k === 1) for (let i = 1; i < n; i++) if (Math.random() < .3) { const q = a.p[i], m = q.clone().add(V(rnd(-.25, .25), rnd(-.25, .2), rnd(-.25, .25))); a.f.push([q, m], [m, m.clone().add(V(rnd(-.22, .22), rnd(-.25, .1), rnd(-.22, .22)))]); } }
    const go = (p, q, w) => { fx.beam(p, q, [4.6 * I, 2.2 * I, 9.5 * I], w * 1.5, a.k * .55); fx.beam(p, q, [15 * I, 12.5 * I, 18 * I], w * .5, a.k); };
    for (let i = 1; i < a.p.length; i++) go(a.p[i - 1], a.p[i], a.w); for (const [p, q] of a.f) go(p, q, a.w * .45);
  }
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
