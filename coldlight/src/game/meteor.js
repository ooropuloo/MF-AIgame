// 隕石法陣：準星落點亮出法陣 → 大顆的先砸下來，小顆的接著一陣落在圈裡 → 地面燒一陣子，站在火裡的一直扣血。自己放的不會傷到自己。不吃手榴彈，只看冷卻。
import * as THREE from 'three';
import { HEAD } from '../core/glsl.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PUFF = 0, GLOW = 14, FIRE = 15, SEG = 48, RINGS = [0, .3, .6, .85, 1, 1.25, 1.6, 1.9], CHUNK = 13, WALLS = [.98, .66, .34], UP = V(0, 1, 0);
/** cool 冷卻、tell 法陣亮多久才砸下來、burn 燒多久（秒）；R 火圈半徑、range 最遠丟多遠（公尺）；dps 火裡每秒扣敵兵多少、foe 對戰時扣對手多少；rain 小隕石幾顆、span 幾秒內落完、bit 每顆的傷害與半徑 */
export const METEOR = { cool: 14, tell: .95, burn: 6, R: 3.4, range: 28, blast: 5.4, dmg: 260, dps: 48, foe: 16, tick: .5, rain: 20, span: 2.5, bit: [110, 2.6] };
/** 多人時每個人的火一個顏色，跟名字旁邊的識別色同色系（順序同 proto.js 的 CSS），壓深一點才像火 */
const TONE = [[1, .34, .03], [.03, .26, 1], [1, .05, .32], [.72, .8, .9]];
/** 燒傷的記號：傷害事件用這個數字分辨是火燒的（見 combat.wound） */
export const BURN = 172;

const NOISE = /* glsl */`
uniform vec3 uTone;
/** 橘紅的火換成玩家的顏色：越白熱的地方越接近白；uTone.x < 0 就維持原色 */
vec3 tone(vec3 c) { if (uTone.x < 0.) return c; float m = max(c.r, max(c.g, c.b)); return m * mix(uTone, vec3(1.), smoothstep(.34, .95, c.g / max(m, 1e-4)) * .8); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), f.x), mix(hash12(i + vec2(0., 1.)), hash12(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * .55 + vn(p * 2.1 + 7.3) * .29 + vn(p * 4.3 + 3.1) * .16; }
uniform vec3 uCam; uniform float uFogK; float air(vec3 w) { return exp(-fogD(distance(w, uCam)) * uFogK); }`;
// 地面：uHit < 0 是法陣，之後是燒焦的火圈。預乘透明度，才能一邊壓黑地面一邊發亮
const DISC_VS = /* glsl */`precision highp float; in vec3 position; in vec3 aP; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP; out vec3 vW; void main() { vP = aP; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const DISC_FS = /* glsl */`${HEAD}${NOISE}
in vec3 vP; in vec3 vW; out vec4 o; uniform float uT, uTell, uHit, uBurn, uK, uSeed, uTop;
float line(float d, float w, float fw) { return smoothstep(w + fw, max(w - fw, 0.), abs(d)) + .22 * exp(-abs(d) * 26.); }
float star(vec2 p, float n, float k, float R, float a0, float w, float fw) { float m = 9.; for (float i = 0.; i < n; i++) { float a = a0 + 6.28318 * i / n; m = min(m, abs(dot(p, vec2(cos(a), sin(a))) - cos(PI * k / n) * R)); } return line(m, w, fw) * smoothstep(R + .004, R - .004, length(p)); }
/** 外圈的符文：每格用亂數挑幾筆，自己畫的，不是任何現成字型 */
float rune(float a, float r) { float c = a / 6.28318 * 30., id = floor(c); vec2 g = vec2(fract(c) * 2. - 1., (r - .92) / .042); if (abs(g.y) > 1. || abs(g.x) > .72) return 0.; float h = hash12(vec2(id, uSeed)), h2 = hash12(vec2(id, uSeed + 5.)), m = abs(g.x - (h - .5) * .9); m = min(m, h2 < .5 ? abs(g.y - (h - .5) * 1.2) : 9.); m = min(m, h > .35 ? abs(g.x * .8 + (h2 > .5 ? g.y : -g.y) * .6) : 9.); m = min(m, h2 > .7 ? abs(length(g) - .55) : 9.); return smoothstep(.22, .08, m); }
void main() {
  float r = length(vP.xy), a = atan(vP.y, vP.x); if (r > vP.z) discard; float edge = smoothstep(vP.z, vP.z - .06, r), fw = max(fwidth(r), 1e-4) * .8; vec3 c = vec3(0.); float al = 0.;
  if (uHit < 0. || uTop > .5) {
    float k = clamp(uT / uTell, 0., 1.), out1 = uHit < 0. ? 1. : max(0., 1. - uHit * 3.), draw = r > .84 ? smoothstep(0., .10, k * 2.8 - .25 - fract(a / 6.28318 + .5)) : smoothstep(0., .25, k * 3. - r), s = 0.;
    s += line(r - .985, .012, fw) + line(r - .86, .006, fw) + line(r - .43, .008, fw) + rune(a + uT * .25 + 6.28318, r) * .9; s += star(vP.xy, 7., 3., .86, uT * .5, .007, fw) + star(vP.xy, 3., 1., .43, -uT * 1.1, .008, fw) * 1.1 + smoothstep(.07, .02, r);
    float fl = .72 + .5 * fbm(vP.xy * 5. + vec2(uT * 1.7, -uT * 2.3)), hot = k * k; c = mix(vec3(1., .15, .02), vec3(1., .30, .055), hot) * s * draw * fl * (1.5 + 2.6 * hot);
    c += vec3(1., .16, .02) * (.08 + .8 * hot * k) * smoothstep(1.02, .1, r) * fbm(vP.xy * 3. - uT) * 1.2; c *= out1; al = .42 * k * out1 * smoothstep(1.12, .9, r) * (1. - uTop);
  } else {
    float n = fbm(vP.xy * 3.1 + uSeed), n2 = fbm(vP.xy * 7. + uSeed * 1.7), left = clamp((uBurn - uHit) / 1.8, 0., 1.), rr = r + (n - .5) * .10;
    al = smoothstep(1.75, .75, r + (n - .5) * .9) * .93 * clamp((uBurn + .6 - uHit) / .8, 0., 1.);
    float w = fbm(vec2(a * 3. + uSeed, uHit * 1.6)), rim = smoothstep(.030, .006, abs(rr - 1.)) * (.5 + w) + .30 * exp(-abs(rr - 1.) * 15.) * (.3 + w * 1.3); c += mix(vec3(1., .15, .015), vec3(1., .42, .09), rim * .7) * rim * 2.2 * left;
    float cr = pow(1. - abs(2. * n - 1.), 13.) + .6 * pow(1. - abs(2. * n2 - 1.), 14.), fl = .25 + 1.5 * pow(vn(vP.xy * 2.3 + vec2(uHit * .9, -uHit * .6) + uSeed), 1.6); c += mix(vec3(1., .09, .006), vec3(1., .33, .05), cr * fl) * cr * fl * smoothstep(1.04, .9, r) * 1.7 * left;
    c += vec3(1., .10, .01) * .16 * fbm(vP.xy * 2. - uHit * .5) * smoothstep(1., .2, r) * left; float q = exp(-uHit * 5.); c += vec3(1., .42, .11) * q * 3.6 * smoothstep(1.3, 0., r); float sh = uHit * 7.5; c += vec3(1., .42, .12) * 2. * smoothstep(.16, 0., abs(r - sh)) * max(0., 1. - sh / 1.9);
  }
  float f = air(vW); o = vec4(tone(c) * uK * f * edge, al * f * edge);
}`;
// 石頭：第 0 個是隕石本體，落地後換成飛散的碎石。迎風面白熱偏藍，其他地方是黑石頭透出火紋
const ROCK_VS = /* glsl */`precision highp float; in vec3 position; in mat4 instanceMatrix; uniform mat4 viewMatrix, projectionMatrix; out vec3 vL; out vec3 vW; void main() { vL = position + instanceMatrix[3].yzx * .13; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ROCK_FS = /* glsl */`${HEAD}${NOISE}
in vec3 vL; in vec3 vW; out vec4 o; uniform vec3 uDir, uAmb; uniform float uHeat, uK, uFlying, uT;
void main() {
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), E = normalize(uCam - vW); if (dot(N, E) < 0.) N = -N;
  float n = fbm(vL.xy * 2.6 + vL.z * 1.9), m = fbm(vL.yz * 3.7 - vL.x * 2.3), cr = pow(1. - abs(2. * n - 1.), 7.) + pow(1. - abs(2. * m - 1.), 9.) * .8, rim = pow(1. - max(dot(N, E), 0.), 2.5);
  vec3 c = vec3(.055, .048, .044) * (.5 + m) * (uAmb * (.65 + .5 * N.y) + vec3(1., .30, .06) * uHeat * uK * .7 * max(.15, .5 - .5 * N.y)); c += mix(vec3(1., .12, .01), vec3(1., .45, .10), cr * uHeat) * cr * uHeat * uHeat * uK * 2.6;
  float lead = uFlying * smoothstep(-.1, .95, dot(N, uDir)); c += (vec3(1., .32, .05) * lead * 3. + vec3(.55, .52, 1.) * pow(lead, 5.) * 3.4 + vec3(1., .22, .03) * rim * 2.4 * uFlying) * uK * (.6 + .8 * m);
  float f = air(vW); o = vec4(tone(c) * f, 1.);
}`;
// 火尾：面向鏡頭的長片，火焰紋理往後流
const TAIL_VS = /* glsl */`precision highp float; in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam, uA, uB; uniform float uR; out vec2 vU; out vec3 vW; void main() { vec3 d = normalize(uB - uA), p = mix(uA - d * uR * 1.15, uB, position.x), s = normalize(cross(d, uCam - p) + 1e-5); p += s * position.y * uR * 2.1; vU = position.xy; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const TAIL_FS = /* glsl */`${HEAD}${NOISE}
in vec2 vU; in vec3 vW; out vec4 o; uniform float uT, uK, uL;
void main() {
  float u = vU.x, x = abs(vU.y), n = fbm(vec2(vU.y * 2.2, u * uL * .55 - uT * 13.)), n2 = fbm(vec2(vU.y * 5. + 9., u * uL * 1.3 - uT * 21.)), w = mix(.62, .34, u) * smoothstep(0., .07, u);
  float k = clamp((w - x) / .42 + (n - .5) * 1.5 + (n2 - .5) * .7 - u * .75, 0., 1.) * smoothstep(1., .72, x) * smoothstep(1., .6, u); if (k < .004) discard;
  vec3 c = mix(vec3(1., .10, .008), vec3(1., .28, .03), smoothstep(.1, .5, k)); c = mix(c, vec3(1., .60, .20), smoothstep(.55, 1., k)); float f = air(vW); o = vec4(tone(c) * (.9 + 4.6 * k * k) * k * uK * f, k * .45 * f);
}`;

// 火舌：三圈往上竄的火焰片，紋理用雜訊往上捲
const WALL_VS = /* glsl */`precision highp float; in vec3 position; in vec4 aP; uniform mat4 viewMatrix, projectionMatrix; uniform float uH; out vec4 vP; out vec3 vW; void main() { vP = aP; vec3 p = position; p.y += aP.y * uH * aP.w; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const WALL_FS = /* glsl */`${HEAD}${NOISE}
in vec4 vP; in vec3 vW; out vec4 o; uniform float uT, uK, uSeed, uLeft;
void main() {
  float cut = smoothstep(.15, 1., vP.z); if (cut <= 0.) discard; float v = vP.y, x = vP.x + uSeed, patchy = smoothstep(.22, .62, vn(vec2(x * .55, uT * .45))), n = fbm(vec2(x * 1.5 + sin(v * 4. - uT * 5. + x * 3.) * .10, v * 1.15 - uT * 1.9)), n2 = fbm(vec2(x * 3.6, v * 2.3 - uT * 3.3));
  float k = clamp((n * .72 + n2 * .42 - .20 - v * .95 / (.35 + .85 * patchy)) * 3.4, 0., 1.) * uLeft * cut * smoothstep(0., .05, v + .02); if (k < .01) discard;
  vec3 c = mix(vec3(1., .085, .006), vec3(1., .27, .028), smoothstep(.08, .55, k)); c = mix(c, vec3(1., .62, .20), smoothstep(.6, 1., k) * smoothstep(.55, .05, v)); float f = air(vW); o = vec4(tone(c) * (.42 + 1.55 * k) * k * uK * f, k * .5 * f);
}`;

/** 跟著色器的 tone() 同一個算法，給粒子和燈用；沒有顏色就原樣 */
const tint = (t, c) => { if (!t) return c; const m = Math.max(...c), k = clamp((c[1] / m - .34) / .61, 0, 1), w = k * k * (3 - 2 * k) * .8; return t.map(v => m * (v + (1 - v) * w)); };

/** 貼地的圓盤：高度由 Meteor.lay 填，多頭蛇也用 */
export function discGeo() { const n = RINGS.length * SEG, g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let i = 0; i < RINGS.length - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * SEG + j, b = i * SEG + (j + 1) % SEG; ix.push(a, b, a + SEG, b, b + SEG, a + SEG); } g.setIndex(ix); return g; }

export class Meteor {
  constructor(g) { this.g = g; this.cd = 0; this.live = []; this.spare = []; this.geo = {}; }
  /** 冷卻剩多少（1 剛放完、0 可以放） */
  get wait() { return this.cd / METEOR.cool; }
  reset() { this.cd = 0; this.clear(); }
  clear() { for (const s of this.live) this.stow(s); this.live.length = 0; }
  // ------------------------------------------------------------ 模型：用完收回來重複用
  build() {
    const { e } = this.g, S = e.S, U = o => ({ uCam: S.uCam, uFogK: S.uFogK, uFogN: S.uFogN, uK: S.uInvEv, uT: { value: 0 }, uTone: { value: V(-1, 0, 0) }, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])) }), mix = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const raw = (vertexShader, fragmentShader, uniforms, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, ...o }), add = (m, order) => { m.frustumCulled = false; m.visible = false; m.renderOrder = order; e.scene.add(m); return m; };
    const disc = top => { return add(new THREE.Mesh(discGeo(), raw(DISC_VS, DISC_FS, U({ uTell: METEOR.tell, uHit: -1, uBurn: METEOR.burn, uSeed: 0, uTop: +top }), { ...mix, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 })), 46); };
    this.geo.rock ??= (() => { const g = new THREE.IcosahedronGeometry(1, 11), p = g.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .16 * Math.sin(v.x * 3.1 + 1) * Math.sin(v.y * 2.7) + .12 * Math.sin(v.z * 5.3 + v.x * 2) + .07 * Math.sin(v.y * 9 + v.z * 7) + .05 * Math.sin(v.x * 15) * Math.sin(v.z * 13) + .025 * Math.sin(v.y * 27 + v.x * 11) * Math.sin(v.z * 23); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } return g; })();
    this.geo.tail ??= (() => { const g = new THREE.BufferGeometry(), P = [], I = []; for (let i = 0; i <= 8; i++) P.push(i / 8, -1, 0, i / 8, 1, 0); for (let i = 0; i < 8; i++) { const a = i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; })();
    const rock = add(new THREE.InstancedMesh(this.geo.rock, raw(ROCK_VS, ROCK_FS, U({ uDir: V(0, -1, 0), uAmb: V(), uHeat: 1, uFlying: 1 })), CHUNK), 20), rain = add(new THREE.InstancedMesh(this.geo.rock, raw(ROCK_VS, ROCK_FS, U({ uDir: V(0, -1, 0), uAmb: V(), uHeat: 1, uFlying: 1 })), METEOR.rain), 20), tail = add(new THREE.Mesh(this.geo.tail, raw(TAIL_VS, TAIL_FS, U({ uA: V(), uB: V(), uR: 1, uL: 8 }), mix)), 61);
    const wall = (() => { const n = WALLS.length * (SEG + 1) * 2, g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); for (let i = 0; i < WALLS.length; i++) for (let j = 0; j < SEG; j++) { const a = (i * (SEG + 1) + j) * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setIndex(ix); return add(new THREE.Mesh(g, raw(WALL_VS, WALL_FS, U({ uSeed: 0, uLeft: 1, uH: 1.15 }), mix)), 48); })();
    return { low: disc(false), top: disc(true), rock, rain, tail, wall };
  }
  stow(s) { const m = s.m; for (const k in m) m[k].visible = false; this.spare.push(m); if (s.l) s.l.d = 0; for (const q of s.em || []) q.on = false; s.snd?.stop(.4); }
  /** 進關前先畫一次，第一次放才不會頓；回傳收起來的函式 */
  warm(at) { const s = { m: this.spare.pop() || this.build(), p: at, R: METEOR.R }; this.survey(s); this.lay(s.m.low, s); this.lay(s.m.top, s, at.y + 2); this.fence(s); s.m.rock.setMatrixAt(0, new THREE.Matrix4().setPosition(at)); s.m.rain.setMatrixAt(0, new THREE.Matrix4().setPosition(at)); s.m.tail.material.uniforms.uB.value.set(at.x, at.y + 3, at.z); for (const k in s.m) s.m[k].visible = true; return () => this.stow(s); }
  /** 每個方向由中心往外量地面高度；碰到牆，或一步落差太大（壕溝壁、平台邊），就到那裡為止 */
  survey(s) {
    const { nav, world: W } = this.g, o = V(), d = V(); s.reach = new Float32Array(SEG); const edge = new Float32Array(SEG).fill(99); s.y = new Float32Array(SEG * RINGS.length); o.set(s.p.x, s.p.y + 1, s.p.z);
    for (let j = 0; j < SEG; j++) { const a = j / SEG * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), h = W.cast(o, d.set(x, 0, z), s.R * 1.9, false); let far = h ? h.dist + .02 : s.R * 2, y = s.p.y, was = 0; for (let i = 0; i < RINGS.length; i++) { const r = RINGS[i] * s.R, k = nav.height(s.p.x + x * r, s.p.z + z * r); if (r < far) { if (Math.abs(k - y) > .12 + (r - was) * .8) edge[j] = far = was + .05; else y = k; } was = r; s.y[i * SEG + j] = y; } s.reach[j] = far; }
    for (let i = 1; i < RINGS.length; i++) for (let j = 0; j < SEG; j++) { const q = (j + 1) % SEG; if (Math.abs(s.y[i * SEG + j] - s.y[i * SEG + q]) > .1 + RINGS[i] * s.R * .13) for (const n of [j, q]) edge[n] = Math.min(edge[n], RINGS[i - 1] * s.R + .05); }
    for (let j = 0; j < SEG; j++) for (let k = -2; k <= 2; k++) s.reach[j] = Math.min(s.reach[j], edge[(j + k + SEG) % SEG]);   // 坡邊：左右兩格跟著縮，不然高低差會拉出尖角
  }
  /** 這個方向、這個距離的地面高度 */
  ground(s, a, r) { const j = Math.round((a / 6.283185 % 1 + 1) % 1 * SEG) % SEG; let i = 0; while (i < RINGS.length - 2 && RINGS[i + 1] * s.R < r) i++; const k = clamp((r / s.R - RINGS[i]) / (RINGS[i + 1] - RINGS[i]), 0, 1); return s.y[i * SEG + j] * (1 - k) + s.y[(i + 1) * SEG + j] * k; }
  /** 圓盤：地上那片跟著坡度走，天花板那片（給 y）是平的 */
  lay(mesh, s, y, k = 1) {
    const P = mesh.geometry.attributes.position, Q = mesh.geometry.attributes.aP;
    for (let i = 0; i < RINGS.length; i++) for (let j = 0; j < SEG; j++) { const a = j / SEG * Math.PI * 2, r = RINGS[i] * s.R * k, x = Math.cos(a), z = Math.sin(a), n = i * SEG + j; P.setXYZ(n, s.p.x + x * r, y ?? s.y[n] + .022, s.p.z + z * r); Q.setXYZ(n, x * RINGS[i], z * RINGS[i], y === undefined ? s.reach[j] / s.R : 1.05); } P.needsUpdate = Q.needsUpdate = true;
  }
  /** 火牆的位置：每圈站在地面上，被牆擋住的那幾段不燒 */
  fence(s) {
    const g = s.m.wall.geometry.attributes, P = g.position, Q = g.aP; let n = 0; WALLS.forEach((w, i) => { const r = w * s.R; for (let j = 0; j <= SEG; j++) { const a = j / SEG * Math.PI * 2 + i, x = s.p.x + Math.cos(a) * r, z = s.p.z + Math.sin(a) * r, y = this.ground(s, a, r), on = s.reach[Math.round(a / 6.28319 * SEG) % SEG] > r ? 1 : 0; for (const v of [0, 1]) { P.setXYZ(n, x, y, z); Q.setXYZW(n++, (a - i) * r * 1.15, v, on, i ? .8 : 1); } } }); P.needsUpdate = Q.needsUpdate = true;
  }
  // ------------------------------------------------------------ 施放
  /** 準星指到的地面；指到人就落在他腳下，指到牆就退到牆前 */
  aim(range = METEOR.range) {
    const { g } = this, p = g.player, o = p.cam, d = p.fwd, h = g.world.bullet(o, d, range).hit; let L = h?.dist ?? range, at = null; for (const f of g.dir.list) { if (f.dead) continue; const r = f.t.raycast(o, d, L); if (r && r.dist < L) { L = r.dist; at = f.pos.clone(); } }
    if (!at) { at = V().copy(o).addScaledVector(d, L); if (h && h.normal.y < .6) at.addScaledVector(h.normal, .6); } at.y = g.nav.height(at.x, at.z); return this.open(at);
  }
  /** 落點卡在倒木、桌子這類東西裡，法陣會被當成四面都是牆：在附近找空一點的地方 */
  open(p) {
    const { g } = this, W = g.world, o = V(), d = V(), room = q => { let n = 0; o.set(q.x, q.y + 1, q.z); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, h = W.cast(o, d.set(Math.cos(a), 0, Math.sin(a)), METEOR.R, false); n += h ? h.dist : METEOR.R; } return n / 12 / METEOR.R; };
    let best = p, k = room(p); if (k > .5) return p; for (const l of [.6, 1.1, 1.7]) { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, q = V(p.x + Math.cos(a) * l, 0, p.z + Math.sin(a) * l); q.y = g.nav.height(q.x, q.z); if (!g.nav.walkable(q.x, q.z) || Math.abs(q.y - p.y) > .6) continue; const n = room(q); if (n > k + .08) { k = n; best = q; } } if (k > .6) break; } return best;
  }
  cast() { const { g } = this; this.cd = METEOR.cool; const p = this.aim(), s = this.drop(p, { mine: true, by: g.match?.me }); g.match?.struck(s.p); return s; }
  /** 在 p 落下一顆。別人放的（mine: false）只播畫面，敵兵的傷害由放的人算 */
  drop(p, { mine = false, by } = {}) {
    const { g } = this, W = g.world, s = { m: this.spare.pop() || this.build(), p: p.clone(), mine, by, tone: g.match && by ? TONE[(by - 1) % TONE.length] : null, t: 0, hit: -1, R: METEOR.R, r: .62, seed: rnd(50), tick: 0 }, o = V(p.x, p.y + 1, p.z), d = V();
    this.survey(s); for (const k in s.m) s.m[k].material.uniforms.uTone.value.set(...(s.tone || [-1, 0, 0]));
    // 上方有天花板就從天花板的法陣裡出來；露天就從斜上方飛進來
    let y = .3, top = null; for (let i = 0; i < 6; i++) { const h = W.bullet(o.set(p.x, p.y + y, p.z), UP, 24).hit; if (!h) break; y += h.dist; if (y > 1.9 && !/^(p_|tube|emi_)/.test(h.mesh?.userData.mat || 'p_')) { top = y; break; } y += .05; }
    const back = V(g.player.pos.x - p.x, 0, g.player.pos.z - p.z); if (back.lengthSq() < .01) back.set(1, 0, 0); back.normalize(); if (!mine) back.applyAxisAngle(UP, .6);
    if (top !== null && top < 9) { s.from = V(p.x, p.y + top, p.z); s.fall = .30; s.r = clamp(top * .17, .4, .62); this.lay(s.m.top, s, p.y + top - .05, .72); s.m.top.visible = true; }
    else { s.from = V(p.x + back.x * 5 + back.z * 7, p.y + (top ?? 24) - 1, p.z + back.z * 5 - back.x * 7); s.fall = .46; o.set(p.x, p.y + 1.2, p.z); const q = d.subVectors(s.from, o), l = q.length(); if (W.cast(o, q.multiplyScalar(1 / l), l)) s.from.set(p.x, s.from.y, p.z); }
    this.lay(s.m.low, s); for (const k of ['low', 'top']) { const u = s.m[k].material.uniforms; u.uSeed.value = s.seed; u.uHit.value = -1; u.uT.value = 0; } s.m.low.visible = true; s.dir = V().subVectors(s.p, s.from).normalize(); s.spin = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
    g.level.ambient(V(p.x, p.y + .5, p.z), s.m.rock.material.uniforms.uAmb.value); s.m.rain.material.uniforms.uAmb.value.copy(s.m.rock.material.uniforms.uAmb.value); this.scatter(s); s.l = { p: V(p.x, p.y + .55, p.z), c: tint(s.tone, [1, .34, .08]), k: 0, r: 7, d: 1e9, t: 0, keep: true }; g.fx.lights.push(s.l);
    g.audio.play('steam_burst', { pos: s.p, gain: .9, rate: .55 }); g.audio.play('wind_gust', { pos: s.p, gain: 1.3, rate: 1.7, delay: .25 }); this.live.push(s); return s;
  }
  // ------------------------------------------------------------ 每格
  update(dt) { this.cd = Math.max(0, this.cd - dt); for (let i = this.live.length; i--;) { const s = this.live[i]; s.t += dt; if (s.hit < 0) this.falling(s, dt); else { this.burning(s, dt); this.pour(s, dt); } if (s.hit > METEOR.burn + .6) { this.live.splice(i, 1); this.stow(s); } } }
  falling(s, dt) {
    const { g } = this, { fx } = g, M = s.m, f = g.e.S.uInvEv.value, k = s.t / METEOR.tell; for (const n in M) M[n].material.uniforms.uT.value = s.t; s.l.k = (.3 + 2.2 * k * k) * f;
    if (Math.random() < dt * 40 * k) { const a = rnd(6.3), r = s.R * Math.sqrt(Math.random()) * .95; fx.add({ x: s.p.x + Math.cos(a) * r, y: s.p.y + .05, z: s.p.z + Math.sin(a) * r, vy: rnd(.8, 2.6), g: -.6, drag: .6, life: rnd(.4, .9), s0: .009, s1: .003, c: tint(s.tone, [34 * f, 12 * f, 2.4 * f]), add: 1, f: GLOW, str: .012, soft: .02 }); }
    const u = (s.t - (METEOR.tell - s.fall)) / s.fall; if (u < 0) return; if (u >= 1) return this.strike(s);
    const at = s.at ??= V(), was = V().copy(s.at); at.lerpVectors(s.from, s.p, u ** 1.25); at.y += s.r * .5; const L = s.from.distanceTo(at), r = s.r * Math.min(1, .25 + u * 4); if (!s.q) { s.q = new THREE.Quaternion(); was.copy(at); }
    s.q.setFromAxisAngle(s.spin, s.t * 5); M.rock.count = 1; M.rock.setMatrixAt(0, new THREE.Matrix4().compose(at, s.q, V(r, r, r))); M.rock.instanceMatrix.needsUpdate = true; M.rock.visible = true; const R = M.rock.material.uniforms; R.uDir.value.copy(s.dir); R.uHeat.value = 1; R.uFlying.value = 1;
    const l = Math.min(9, L), T = M.tail.material.uniforms; M.tail.visible = l > .3; T.uA.value.copy(at); T.uB.value.copy(at).addScaledVector(s.dir, -l); T.uR.value = r; T.uL.value = l; fx.light(at, tint(s.tone, [1, .42, .12]), 14 * f, 15, .04);
    for (let i = 0, n = clamp(Math.ceil(was.distanceTo(at) / .55), 2, fx.max < 400 ? 4 : 7); i < n; i++) { const q = V().lerpVectors(was, at, (i + rnd()) / n); fx.add({ x: q.x + rnd(-r, r) * .5, y: q.y + rnd(0, r), z: q.z + rnd(-r, r) * .5, vx: -s.dir.x * 2 + rnd(-.8, .8), vy: -s.dir.y * 2 + rnd(-.5, .8), vz: -s.dir.z * 2 + rnd(-.8, .8), drag: 2, life: rnd(.10, .24), s0: r * 1.15, s1: r * .5, c: tint(s.tone, i % 2 ? [5 * f, 1.5 * f, .2 * f] : [8 * f, 3.4 * f, .8 * f]), a: .55, add: .85, cool: .6, f: FIRE, w: rnd(-3, 3), soft: .2 }); }
    if (Math.random() < dt * 40) fx.add({ x: at.x, y: at.y + r, z: at.z, vx: rnd(-.3, .3), vy: rnd(.1, .6), vz: rnd(-.3, .3), drag: 1, life: rnd(.9, 1.8), s0: r * .5, s1: r * 1.7, ease: true, c: [.07, .065, .06], a: .42, f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.6, .6), soft: .4, fin: .1 });
  }
  strike(s) {
    const { g } = this, { fx } = g, M = s.m, f = g.e.S.uInvEv.value, p = s.p, R = s.R; s.hit = 0; s.tick = .35; M.tail.visible = false; g.combat.explode(p, { r: METEOR.blast, dmg: METEOR.dmg, mine: s.mine, hurt: s.mine ? 0 : .85, by: s.by, lift: 1.1, size: 1.5 }); g.audio.play('rumble_far', { gain: .9 }); g.level.trees?.blast(p, 2, () => {});
    // 往上竄的火柱、貼地往外推的火浪、焦痕
    for (let i = 0; i < 12; i++) { const a = rnd(6.3), r = rnd(.7); fx.add({ x: p.x + Math.cos(a) * r, y: p.y + rnd(.1, .7), z: p.z + Math.sin(a) * r, vx: Math.cos(a) * rnd(.6), vy: rnd(5, 13), vz: Math.sin(a) * rnd(.6), drag: 2.6, life: rnd(.32, .75), s0: rnd(.5, .85), s1: .3, ease: true, c: tint(s.tone, i % 3 ? [7 * f, 2.2 * f, .35 * f] : [13 * f, 6 * f, 1.8 * f]), a: .8, add: .9, cool: .5, f: FIRE, w: rnd(-2, 2), str: .06, soft: .3 }); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + rnd(.3); fx.add({ x: p.x + Math.cos(a) * .5, y: p.y + rnd(.1, .3), z: p.z + Math.sin(a) * .5, vx: Math.cos(a) * rnd(7, 11), vy: rnd(.2, 1.4), vz: Math.sin(a) * rnd(7, 11), drag: 4.6, life: rnd(.3, .6), s0: .35, s1: rnd(.6, .95), ease: true, c: tint(s.tone, [6.5 * f, 2 * f, .3 * f]), a: .75, add: .9, cool: .7, f: FIRE, w: rnd(-3, 3), soft: .3 }); }
    fx.decal(V(p.x, p.y + .004, p.z), UP, R * 1.05, 7, 1); fx.shake = Math.max(fx.shake, clamp(1.6 - g.player.pos.distanceTo(p) / 14, 0, 1)); g.pad?.(.8, 1);
    // 碎石：幾顆留在圈裡，其他往外飛
    s.bits = Array.from({ length: CHUNK }, (_, i) => { const a = rnd(6.283), stay = i < 4, v = stay ? rnd(.3, 1.2) : rnd(2, 6.5), r = stay ? rnd(.13, .24) : rnd(.04, .12); return { r, p: V(p.x + Math.cos(a) * .2, p.y + .3, p.z + Math.sin(a) * .2), v: V(Math.cos(a) * v, stay ? rnd(1.5, 3) : rnd(4, 9), Math.sin(a) * v), q: new THREE.Quaternion().setFromAxisAngle(UP, a), w: V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), s: rnd(5, 14), k: s.reach[Math.min(SEG - 1, a / 6.284 * SEG | 0)] }; }); M.rock.count = CHUNK; M.rock.visible = true; M.rock.material.uniforms.uFlying.value = 0; this.toss(s, 0); this.fence(s); M.wall.visible = true; M.wall.material.uniforms.uSeed.value = s.seed;
    // 火：沿著圈一叢一叢，中間幾叢；煙少一點，才看得到火裡有誰
    const few = fx.max < 400, N = few ? 3 : 5, spots = Array.from({ length: N }, (_, i) => [i / N * 6.283 + rnd(.3), R * rnd(.72, .94), .42]).concat([[rnd(6.3), R * .35, .5]]); s.em = [];
    for (const [a, d, r] of spots) { if (s.reach[Math.min(SEG - 1, a % 6.283 / 6.283 * SEG | 0)] < d) continue; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, h = this.ground(s, a, d); s.em.push(fx.emit('fire', V(x, h, z), { r, sec: METEOR.burn, n: few ? .7 : 1, tint: .42, tone: s.tone && (c => tint(s.tone, c)), dark: true, smoke: .25, far: 60 })); }
    s.l.c = tint(s.tone, [1, .42, .12]); s.l.r = 9; s.l.t = 0; s.snd = g.audio.loop('fire_loop', { pos: V(p.x, p.y + .4, p.z), gain: 1.5, fade: .15 });
  }
  /** 小隕石落在哪、什麼時候落：由落點座標推出來，多人時每個人看到的都一樣 */
  scatter(s) {
    let k = (Math.round(s.p.x * 1000) * 73856093 ^ Math.round(s.p.z * 1000) * 19349663) >>> 0; const R = () => { k = k + 0x6D2B79F5 >>> 0; let t = Math.imul(k ^ k >>> 15, k | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }, a0 = R() * 6.283;
    s.rain = Array.from({ length: METEOR.rain }, (_, i) => { const a = a0 + i * 2.4, far = (.38 + .62 * R()) * s.R, t = .1 + (i + R() * .8) / METEOR.rain * (METEOR.span - .1), r = .2 + R() ** 2 * .24, d = Math.min(far, s.reach[Math.min(SEG - 1, (a % 6.283185) / 6.283185 * SEG | 0)] - .25); return { t, r, p: V(s.p.x + Math.cos(a) * d, this.ground(s, a, d), s.p.z + Math.sin(a) * d), was: null, done: d < .3, spin: V(R() - .5, R() - .5, R() - .5).normalize() }; });
  }
  /** 大顆落地之後，小的一顆接一顆砸下來 */
  pour(s) {
    if (!s.rain) return; const { g } = this, { fx } = g, M = s.m.rain, f = g.e.S.uInvEv.value, m = new THREE.Matrix4(), q = new THREE.Quaternion(), dur = s.fall * 1.25, few = fx.max < 400; let n = 0; M.material.uniforms.uT.value = s.t; M.material.uniforms.uDir.value.copy(s.dir);
    for (const b of s.rain) {
      if (b.done) continue; const u = (s.hit - b.t + dur) / dur; if (u < 0) continue; if (u >= 1) { b.done = true; this.land(s, b); continue; }
      const at = V(b.p.x + (s.from.x - s.p.x), s.from.y, b.p.z + (s.from.z - s.p.z)).lerp(b.p, u ** 1.2), was = b.was || at.clone(), r = b.r * Math.min(1, .3 + u * 3); at.y += b.r * .4; M.setMatrixAt(n++, m.compose(at, q.setFromAxisAngle(b.spin, s.t * 9), V(r, r, r)));
      for (let i = 0, c = clamp(Math.ceil(was.distanceTo(at) / .4), 1, few ? 2 : 4); i < c; i++) { const k = (i + rnd()) / c; fx.add({ x: was.x + (at.x - was.x) * k, y: was.y + (at.y - was.y) * k + r * .5, z: was.z + (at.z - was.z) * k, vx: -s.dir.x * 2, vy: -s.dir.y * 2, vz: -s.dir.z * 2, drag: 2, life: rnd(.1, .22), s0: r * 1.25, s1: r * .4, c: tint(s.tone, i % 2 ? [5 * f, 1.5 * f, .2 * f] : [8 * f, 3.4 * f, .8 * f]), a: .6, add: .85, cool: .6, f: FIRE, w: rnd(-3, 3), soft: .2 }); }
      b.was = at.clone();
    }
    M.count = n; M.visible = n > 0; if (n) M.instanceMatrix.needsUpdate = true;
  }
  /** 小隕石落地 */
  land(s, b) {
    const { g } = this, { fx } = g, f = g.e.S.uInvEv.value, { p } = b, few = fx.max < 400; g.combat.explode(p, { r: METEOR.bit[1], dmg: METEOR.bit[0], mine: s.mine, hurt: s.mine ? 0 : .2, by: s.by, lift: .8, size: .55, small: true });
    for (let i = 0, n = few ? 5 : 8; i < n; i++) { const a = rnd(6.3); fx.add({ x: p.x, y: p.y + rnd(.1, .4), z: p.z, vx: Math.cos(a) * rnd(.8), vy: rnd(2.5, 7), vz: Math.sin(a) * rnd(.8), drag: 3, life: rnd(.25, .5), s0: rnd(.28, .5), s1: .2, ease: true, c: tint(s.tone, i % 3 ? [7 * f, 2.2 * f, .35 * f] : [12 * f, 5.4 * f, 1.5 * f]), a: .8, add: .9, cool: .5, f: FIRE, w: rnd(-2, 2), str: .05, soft: .3 }); }
    for (let i = 0, n = few ? 5 : 9; i < n; i++) { const a = i / n * 6.283 + rnd(.4), v = rnd(3, 6); fx.add({ x: p.x, y: p.y + .15, z: p.z, vx: Math.cos(a) * v, vy: rnd(1, 5), vz: Math.sin(a) * v, g: 9, drag: .6, life: rnd(.4, .8), s0: .018, s1: .006, c: tint(s.tone, [34 * f, 12 * f, 2.4 * f]), add: 1, f: GLOW, str: .02, soft: .02 }); }
    fx.light(V(p.x, p.y + .5, p.z), tint(s.tone, [1, .42, .12]), 16 * f, 8, .16); fx.decal(V(p.x, p.y + .005, p.z), UP, b.r * 3.2, 7, 1); fx.shake = Math.max(fx.shake, clamp(.55 - g.player.pos.distanceTo(p) / 22, 0, .5));
  }
  toss(s, dt) {
    const M = s.m.rock, m = new THREE.Matrix4(), q = new THREE.Quaternion(); s.bits.forEach((b, i) => {
      if (!b.rest && dt) { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.q.premultiply(q.setFromAxisAngle(b.w, b.s * dt)); const dx = b.p.x - s.p.x, dz = b.p.z - s.p.z, l = Math.hypot(dx, dz); if (l > b.k - b.r) { b.v.x *= -.3; b.v.z *= -.3; b.p.x = s.p.x + dx / l * (b.k - b.r); b.p.z = s.p.z + dz / l * (b.k - b.r); b.k = l; } const y = this.ground(s, Math.atan2(dz, dx), Math.hypot(b.p.x - s.p.x, b.p.z - s.p.z)) + b.r * .6; if (b.p.y < y) { b.p.y = y; if (b.v.y > -1.2) b.rest = true; else { b.v.multiplyScalar(.42); b.v.y *= -.7; b.s *= .4; } } }
      const k = b.r * clamp((METEOR.burn + .6 - s.hit) / .5, 0, 1); M.setMatrixAt(i, m.compose(b.p, b.q, V(k, k * .8, k))); }); M.instanceMatrix.needsUpdate = true;
  }
  /** 這個點是不是在火圈裡（被牆擋住的方向不算） */
  inside(s, x, y, z) { const dx = x - s.p.x, dz = z - s.p.z, d = Math.hypot(dx, dz); if (d > s.R + .15 || Math.abs(y - s.p.y) > 1.2) return false; return d < .3 || s.reach[Math.floor((Math.atan2(dz, dx) / 6.2832 + 1) % 1 * SEG) % SEG] > d; }
  burning(s, dt) {
    const { g } = this, f = g.e.S.uInvEv.value; s.hit += dt; const left = clamp((METEOR.burn - s.hit) / 1.8, 0, 1); for (const n of ['low', 'top']) s.m[n].material.uniforms.uHit.value = s.hit; if (s.hit > .4) s.m.top.visible = false; s.m.rock.material.uniforms.uHeat.value = .8 * Math.exp(-s.hit * .8) + .2 * left; { const u = s.m.wall.material.uniforms; u.uT.value = s.hit; u.uLeft.value = Math.min(1, left * 1.3) * Math.min(1, s.hit * 5); u.uH.value = 1.15 + 1.3 * Math.exp(-s.hit * 3.2); s.m.wall.visible = left > 0; } this.toss(s, dt); s.l.k = 3.4 * left * f; if (left < .5) { s.snd?.stop(1); s.snd = null; }
    if (s.hit > METEOR.burn || (s.tick -= dt) > 0) return; s.tick += METEOR.tick;
    if (s.mine) for (const q of [...g.dir.list]) if (!q.dead && this.inside(s, q.pos.x, q.pos.y, q.pos.z)) { const a = rnd(6.3); g.combat.wound(q, 'torso', METEOR.dps * METEOR.tick, V(Math.cos(a) * .5, .8, Math.sin(a) * .5).normalize(), V(q.pos.x, q.pos.y + .9, q.pos.z), true, BURN); }
    const p = g.player; if (!s.mine && !p.dead && this.inside(s, p.pos.x, p.pos.y, p.pos.z)) g.hurt(METEOR.foe * METEOR.tick * (g.match?.harm(s.by) ?? 1), s.p, 'burn', s.by);
  }
}
