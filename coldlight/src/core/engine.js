import * as THREE from 'three';
import { HEAD, QUAD_VS } from './glsl.js';
import { Textures } from './textures.js';
import { depthSkinned } from './dynamic.js';

export const QUALITY = {
  low: { w: 960, h: 540, msaa: 0, texSize: 1024, aniso: 2, shafts: 10, bloom: 4, sun: 2048 },
  mid: { w: 1280, h: 720, msaa: 0, texSize: 2048, aniso: 4, shafts: 16, bloom: 5, sun: 4096 },
  high: { w: 1600, h: 900, msaa: 4, texSize: 2048, aniso: 8, shafts: 24, bloom: 5, sun: 4096 },
};
export const GUN_DEPTH = .06;   // 第一人稱武器獨佔的深度區段，動態模糊與景深靠它辨認

const post = (frag, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float; in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: HEAD + 'in vec2 vUv; out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false });
const v = x => ({ value: x });

export class Engine {
  constructor(canvas, quality = 'mid') {
    this.q = { ...QUALITY[quality] }; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.autoClear = false; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(1);
    this.gl = r.getContext(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(62, 16 / 9, .05, 120); this.cam.rotation.order = 'YXZ';
    this.blackCube = new THREE.CubeTexture(Array.from({ length: 6 }, () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; })); this.blackCube.needsUpdate = true;
    const shadow = (res, bits) => { const rt = new THREE.WebGLRenderTarget(res, res, { depthTexture: new THREE.DepthTexture(res, res, bits), generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat, type: THREE.UnsignedByteType }); const d = rt.depthTexture; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return rt; };
    this.rtSun = shadow(this.q.sun, THREE.UnsignedShortType); this.rtDyn = shadow(1024, THREE.UnsignedShortType);
    // 陰影取樣器綁到沒初始化的深度圖會讓整個 draw 失敗，所以先清一次
    for (const t of [this.rtSun, this.rtDyn]) { r.setRenderTarget(t); r.clear(true, true, false); } r.setRenderTarget(null);
    this.S = { uCam: v(new THREE.Vector3()), uSunL: v(new THREE.Vector3(0, 1, 0)), uSunCol: v(new THREE.Vector3()), uSunMat: v(new THREE.Matrix4()), uSunRes: v(this.q.sun), uSunMap: v(this.rtSun.depthTexture), uDynMat: v(new THREE.Matrix4()), uDynOn: v(0), uDynMap: v(this.rtDyn.depthTexture),
      uPr: v(null), uPg: v(null), uPb: v(null), uPmin: v(new THREE.Vector3()), uPinv: v(new THREE.Vector3()), uPn: v(new THREE.Vector3(1, 1, 1)), uLmGain: v(1),
      uNL: v(0), uLP: v([0, 1, 2, 3].map(() => new THREE.Vector4())), uLC: v([0, 1, 2, 3].map(() => new THREE.Vector3())), uSpot: v(new THREE.Vector4()), uSpotDir: v(new THREE.Vector3()), uFogCol: v(new THREE.Vector3(.012, .016, .019)), uFogN: v(0), uFogUp: v(new THREE.Vector4(1, 1, 1, 1)), uFogB0: v(new THREE.Vector3(1e6, 1e6, 1e6)), uFogB1: v(new THREE.Vector3(2e6, 2e6, 2e6)), uFogK: v(.012), uNB: v(0), uBL: v(0), uBA: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uBB: v(Array.from({ length: 12 }, () => new THREE.Vector3())), uNO: v(0), uOcc: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uTime: v(0), uDbg: v(0), uInvEv: v(1 / 9), uWater: v(0), uBare: v(0), uSoil: v(new THREE.Vector3(.27, .255, .23)), uPond: v(new THREE.Vector4()), uSpotOc: v(0), uGunFill: v(new THREE.Vector4(0, 0, 0, 0)) };
    this.post = post; this.GUN_DEPTH = GUN_DEPTH; this.gunProj = v(new THREE.Matrix4()); this.gunFov = 52; this.dynEnv = { uEnv: v(this.blackCube), uEnvK: v(0), uEnvPos: v(new THREE.Vector3()), uEnvMin: v(new THREE.Vector3(-1, -1, -1)), uEnvMax: v(new THREE.Vector3(1, 1, 1)) };
    this.depthMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', fragmentShader: 'precision mediump float; out vec4 o; void main() { o = vec4(1.); }', side: THREE.DoubleSide, colorWrite: false });
    // 矩陣相乘的順序要跟 STATIC_VS 一模一樣，深度才會逐位元相同
    this.preMat = this.depthMat.clone(); this.preMat.vertexShader = 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main() { vec4 w = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * w; }'; this.preScene = new THREE.Scene(); this.preScene.matrixWorldAutoUpdate = false; this.preScene.overrideMaterial = this.preMat;
    this.tex = new Textures(this);
    this.look = { sunK: .19, exposure: 7.7, key: .16, sat: .82, bloom: .055, vignette: .34, grain: .034, ca: .0010, sharpen: .38, shaft: .55, tintLo: new THREE.Vector3(.86, 1.0, 1.10), tintHi: new THREE.Vector3(1.04, 1.0, .95), damage: 0, fade: 1, dof: 0, desat: 0 };
    this.ev = this.look.exposure; this.prevRot = new THREE.Matrix3(); this.first = true; this.frame = 0; this.buildPost(); this.resize(); addEventListener('resize', () => this.resize());
  }
  buildPost() {
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const S = this.S;
    this.mDown = post(`uniform sampler2D t; uniform vec2 px; uniform float karis; vec3 k(vec3 c) { return min(c, vec3(60.)); }
      void main() { vec3 a = k(texture(t, vUv + px * vec2(-1., -1.)).rgb), b = k(texture(t, vUv + px * vec2(1., -1.)).rgb), c = k(texture(t, vUv + px * vec2(-1., 1.)).rgb), d = k(texture(t, vUv + px * vec2(1., 1.)).rgb), e = k(texture(t, vUv).rgb);
        if (karis > .5) { vec4 w = 1. / (1. + vec4(lum(a), lum(b), lum(c), lum(d))); float we = 1. / (1. + lum(e)); o = vec4((a * w.x + b * w.y + c * w.z + d * w.w + e * we * 2.) / (dot(w, vec4(1.)) + 2. * we), 1.); } else o = vec4((a + b + c + d) * .1875 + e * .25, 1.); }`, { t: v(null), px: v(new THREE.Vector2()), karis: v(0) });
    this.mUp = post(`uniform sampler2D t, tb; uniform vec2 px; uniform float k; void main() { vec3 s = texture(tb, vUv).rgb * .25; for (int i = 0; i < 4; i++) { vec2 d = vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.); s += texture(tb, vUv + d * px).rgb * .125 + texture(tb, vUv + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * px * 1.5).rgb * .0625; } o = vec4(mix(texture(t, vUv).rgb, s, k), 1.); }`, { t: v(null), tb: v(null), px: v(new THREE.Vector2()), k: v(.6) });
    this.mShaft = post(`uniform highp sampler2D tDepth; uniform sampler2DShadow uSunMap; uniform mat4 uSunMat, uInv; uniform vec3 uCam, uSunL, uSunCol; uniform int steps; uniform float uSeed, uDens, uLen, uLenG; uniform float uTime;
      void main() { float z = textureLod(tDepth, vUv, 0.).r; float lim = uLen; if (z < ${GUN_DEPTH}) { z = 1.; lim = uLenG; } else z = (z - ${GUN_DEPTH}) / ${(1 - GUN_DEPTH).toFixed(3)}; vec4 h = uInv * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 d = h.xyz / h.w - uCam; float L = length(d); d /= L; L = min(L, lim); float st = L / float(steps); vec2 q = floor(gl_FragCoord.xy); float j = fract((mod(q.x, 4.) * 4. + mod(q.y, 4.)) * .4375 + hash12(floor(q / 4.)) * .0 + uSeed); float s = 0.;
        for (int i = 0; i < steps; i++) { vec3 p = uCam + d * (float(i) + j) * st; vec3 c = (uSunMat * vec4(p, 1.)).xyz; float k = all(lessThan(abs(c - .5), vec3(.5))) ? textureLod(uSunMap, c, 0.) : 0.; s += k * (.75 + .25 * sin(p.x * 2.1 + uTime * .11 + sin(p.y * 2.7 - uTime * .07) + p.z * 1.7)); }
        float m = dot(d, uSunL), g = .62, ph = (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5) * .55 + .45; o = vec4(uSunCol * (s * st * uDens * ph), 1.); }`, { tDepth: v(null), uSunMap: S.uSunMap, uSunMat: S.uSunMat, uInv: v(new THREE.Matrix4()), uCam: S.uCam, uSunL: S.uSunL, uSunCol: S.uSunCol, steps: v(16), uSeed: v(0), uDens: v(.0011), uLen: v(16), uLenG: v(16), uTime: S.uTime });
    this.mBox = post(`uniform sampler2D t; uniform vec2 px; void main() { vec3 s = vec3(0.); for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) s += texture(t, vUv + (vec2(i, j) * 2. - .5) * px).rgb; o = vec4(s * .25, 1.); }`, { t: v(null), px: v(new THREE.Vector2()) });
    this.mComp = post(`uniform sampler2D tHdr, tBloom, tShaft; uniform highp sampler2D tDepth; uniform mat3 uRe; uniform vec2 uTan, uRes; uniform float uExp, uSat, uBloom, uVig, uGrain, uCa, uShut, uSeed, uDmg, uFade, uDesat, uShaft, uShaftG; uniform vec3 uLo, uHi; uniform vec4 uDof;
      vec3 fetch(vec2 p) { return min(textureLod(tHdr, p, 0.).rgb, vec3(80.)); }
      vec3 filmic(vec3 x) { x = max(x, 0.); vec3 a = x * (x * 2.51 + .03), b = x * (x * 2.43 + .59) + .14; return a / b; }
      void main() { vec2 p = vUv, n = p * 2. - 1.; float z = textureLod(tDepth, p, 0.).r; bool gun = z < ${GUN_DEPTH}; vec3 c = fetch(p); float jit = ign(gl_FragCoord.xy + uSeed * 61.);
        vec3 d = uRe * vec3(n * uTan, -1.); vec2 vel = gun ? vec2(0.) : (n - d.xy / (-d.z * uTan)) * .5 * uShut; vel *= min(1., .045 / max(length(vel), 1e-5)); float px = length(vel * uRes);
        if (px > 1.2) { vec3 s = c; float w = 1.; for (int i = 0; i < 7; i++) { vec2 q = p + vel * ((float(i) + jit) / 7. - .5); if (textureLod(tDepth, q, 0.).r < ${GUN_DEPTH}) continue; s += fetch(q); w += 1.; } c = s / w; }
        else if (uDof.x > .01) { float dz = gun ? smoothstep(uDof.y, uDof.z, z) * 0. + (1. - smoothstep(uDof.y, uDof.z, z)) : uDof.w; float rad = dz * uDof.x * 5.5; if (rad > .4) { vec3 s = c; float w = 1.; for (int i = 0; i < 10; i++) { float a = (float(i) + jit) * 2.399963, rr = sqrt((float(i) + .5) / 10.) * rad; vec2 q = p + vec2(cos(a), sin(a)) * rr / uRes; bool g2 = textureLod(tDepth, q, 0.).r < ${GUN_DEPTH}; float k = g2 == gun ? 1. : .15; s += fetch(q) * k; w += k; } c = s / w; } }
        else if (uCa > 0.) { vec2 off = n * dot(n, n) * uCa; c.r = fetch(p - off).r; c.b = fetch(p + off).b; }
        c = mix(c, textureLod(tBloom, p, 0.).rgb, uBloom); if (!gun) c += textureLod(tShaft, p, 0.).rgb * uShaft; else c += textureLod(tShaft, p, 0.).rgb * uShaftG;
        c *= uExp; float vg = 1. - uVig * pow(dot(n * vec2(.92, .86), n * vec2(.92, .86)), 1.15); c *= max(vg, .05);
        float l = lum(c); c = mix(vec3(l), c, uSat * (1. - uDesat)); c *= mix(uLo, uHi, smoothstep(.02, .9, l)); c = filmic(c * .82);
        c = mix(c, c * c * (3. - 2. * c), .22); c = pow(c, vec3(1. / 2.2)); c = c * .985 + vec3(.004, .007, .009);
        float gr = hash12(gl_FragCoord.xy + fract(uSeed * 7.31) * 517.) + hash12(gl_FragCoord.yx * 1.37 + fract(uSeed * 3.77) * 311.) - 1.; c += gr * uGrain * (1. - .6 * lum(c));
        float e = smoothstep(.35, 1.25, length(n * vec2(.95, 1.))); c = mix(c, vec3(.30, .015, .01) * (.35 + lum(c)), e * uDmg); o = vec4(c * uFade, 1.); }`,
      { tHdr: v(null), tBloom: v(null), tShaft: v(null), tDepth: v(null), uRe: v(new THREE.Matrix3()), uTan: v(new THREE.Vector2()), uRes: v(new THREE.Vector2()), uExp: v(1), uSat: v(1), uBloom: v(.05), uVig: v(.3), uGrain: v(.04), uCa: v(0), uShut: v(.5), uSeed: v(0), uDmg: v(0), uFade: v(1), uDesat: v(0), uShaft: v(1), uShaftG: v(.12), uLo: v(new THREE.Vector3()), uHi: v(new THREE.Vector3()), uDof: v(new THREE.Vector4()) });
    // FXAA（亮度邊緣）＋對比自適應銳化，一次畫到畫布；放大交給瀏覽器合成
    this.mFinal = post(`uniform sampler2D t; uniform vec2 px; uniform float uSharp; void main() { vec3 m = textureLod(t, vUv, 0.).rgb, a = textureLod(t, vUv + vec2(0., -px.y), 0.).rgb, b = textureLod(t, vUv + vec2(-px.x, 0.), 0.).rgb, c = textureLod(t, vUv + vec2(px.x, 0.), 0.).rgb, d = textureLod(t, vUv + vec2(0., px.y), 0.).rgb;
        float lm = m.g, la = a.g, lb = b.g, lc = c.g, ld = d.g, mn = min(lm, min(min(la, lb), min(lc, ld))), mx = max(lm, max(max(la, lb), max(lc, ld))), rg = mx - mn;
        if (rg > max(.06, mx * .16)) { vec2 g = vec2(la - ld, lb - lc); g = vec2(-(la - ld), lb - lc).yx; float nw = textureLod(t, vUv - px * .5, 0.).g; vec2 dir = normalize(vec2(-(ld - la), lc - lb) + 1e-5); vec3 e = .5 * (textureLod(t, vUv + dir * px * .6, 0.).rgb + textureLod(t, vUv - dir * px * .6, 0.).rgb); m = mix(m, e, .65); o = vec4(m, 1.); return; }
        vec3 lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))); vec3 w = sqrt(clamp(min(lo, 1. - hi) / max(hi, 1e-3), 0., 1.)) * -mix(.125, .2, uSharp) * uSharp; o = vec4(clamp((m + (a + b + c + d) * w) / (1. + 4. * w), 0., 1.), 1.); }`, { t: v(null), px: v(new THREE.Vector2()), uSharp: v(.4) });
  }
  /** 主畫面 App 模式下，轉向事件可能早於真正的尺寸，所以每格開頭核對一次。 */
  fit() { if (innerWidth !== this.vw || innerHeight !== this.vh) this.resize(); }
  setQuality(name) { const q = QUALITY[name]; if (!q) return; this.tex.maxSize = q.texSize; Object.assign(this.q, { w: q.w, h: q.h, msaa: q.msaa, shafts: q.shafts, bloom: q.bloom }); this.scale = 1; this.w = 0; this.resize(); }
  resize() {
    const W = this.vw = innerWidth, H = this.vh = innerHeight; if (!W || !H) return; const asp = W / H, area = this.q.w * this.q.h * (this.scale || 1) ** 2, dpr = Math.min(devicePixelRatio || 1, 2);
    let h = Math.sqrt(area / asp), w = h * asp; const k = Math.min(1, W * dpr / w); w = Math.max(320, Math.round(w * k / 8) * 8); h = Math.max(180, Math.round(h * k / 8) * 8);
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = asp; this.cam.updateProjectionMatrix();
    for (const k of ['rtMain', 'rtShaft', 'rtShaft2', 'rtLdr']) this[k]?.dispose(); this.rtB?.forEach(t => t.dispose());
    const hdr = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rtMain = new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: true, samples: this.q.msaa, depthTexture: dt, resolveDepthBuffer: true });
    this.rtShaft = new THREE.WebGLRenderTarget(w >> 2, h >> 2, hdr); this.rtShaft2 = new THREE.WebGLRenderTarget(w >> 2, h >> 2, hdr); this.rtB = []; for (let i = 0; i < this.q.bloom; i++) this.rtB.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), hdr)), this.rtB.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), hdr));
    this.rtLdr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.onResize?.(w, h);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  setSun({ dir, color, strength }, bounds, objects) {
    const S = this.S, d = new THREE.Vector3(...dir).normalize(); S.uSunL.value.copy(d).negate(); S.uSunCol.value.set(color[0], color[1] * .93, color[2] * .80).multiplyScalar(strength / Math.PI * this.look.sunK);   // 直射光的顯示強度另外壓低，日光斑才留得住暖色；反彈光仍照烘焙的強度
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), b = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) b.expandByPoint(p.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).applyMatrix4(inv));
    b.expandByScalar(.2); const c = this.sunCam = new THREE.OrthographicCamera(b.min.x, b.max.x, b.max.y, b.min.y, -b.max.z, -b.min.z); c.matrixAutoUpdate = false; c.matrix.copy(m); c.matrixWorld.copy(m); c.matrixWorldInverse.copy(inv); c.matrixWorldAutoUpdate = false;
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); S.uSunMat.value.copy(bias).multiply(c.projectionMatrix).multiply(inv);
    this.sunBasis = m; const sc = new THREE.Scene(); sc.overrideMaterial = this.depthMat; const back = objects.map(o => o.parent); for (const o of objects) { o.visible = true; sc.add(o); }
    this.r.setRenderTarget(this.rtSun); this.r.clear(true, true, false); this.r.render(sc, c); objects.forEach((o, i) => back[i].add(o)); this.r.setRenderTarget(null);
  }
  /** 靜態場景先只寫深度，被擋住的像素就不用跑昂貴的牆面著色。 */
  /** 室內盒子 [x0,y0,z0,x1,y1,z1]：視線在裡面走的那段不算霧；沒給就移到很遠的地方，等於沒有。 */
  setFogBox(b) { const S = this.S; S.uFogB0.value.set(...(b ? b.slice(0, 3) : [1e6, 1e6, 1e6])); S.uFogB1.value.set(...(b ? b.slice(3) : [2e6, 2e6, 2e6])); }
  prepass() {
    const L = this.solid; if (!L) return; const hid = this.hid ??= []; hid.length = 0; for (const o of L.children) if (o.visible && !o.userData.solid) { o.visible = false; hid.push(o); }
    this.preScene.children[0] = L; this.r.render(this.preScene, this.cam); this.preScene.children.length = 0; for (const o of hid) o.visible = true;
  }
  /** 會動的投影者（圖層 2）畫進 1024 的小陰影圖，範圍跟著鏡頭前方走；沒有人在場就關掉。 */
  shadowDyn() {
    const S = this.S, list = this.casters; if (!this.sunCam || !list?.length || S.uSunCol.value.lengthSq() === 0) { S.uDynOn.value = 0; return; }
    const c = this.dynCam ??= Object.assign(new THREE.OrthographicCamera(-9, 9, 9, -9, -20, 20), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }), f = new THREE.Vector3(0, 0, -5.5).applyQuaternion(this.cam.quaternion); f.y = 0; f.add(this.cam.position);
    const inv = this.sunBasis.clone().invert(), p = f.applyMatrix4(inv), t = 18 / 1024; p.x = Math.round(p.x / t) * t; p.y = Math.round(p.y / t) * t; c.matrixWorld.copy(this.sunBasis).multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.layers.set(2);
    S.uDynMat.value.copy(new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); S.uDynOn.value = 1;
    this.skinDepth ??= depthSkinned(); for (const o of list) o.onBeforeShadow?.(); S.uDynMap.value = null; this.r.setRenderTarget(this.rtDyn); this.r.clear(true, true, false); this.scene.overrideMaterial = this.skinDepth; this.r.render(this.scene, c); this.scene.overrideMaterial = null; for (const o of list) o.onAfterShadow?.(); S.uDynMap.value = this.rtDyn.depthTexture;
  }
  render(dt, exposureTarget) {
    this.tex.step();
    const { r, S, cam, look } = this, gl = this.gl; this.frame++; S.uTime.value += dt; r.info.reset(); cam.updateMatrixWorld(); S.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    if (exposureTarget) this.ev += (exposureTarget - this.ev) * (this.first ? 1 : 1 - Math.exp(-dt * (exposureTarget > this.ev ? 1.6 : 4)));
    S.uInvEv.value = 1 / this.ev; this.gunCam ??= new THREE.PerspectiveCamera(); Object.assign(this.gunCam, { fov: this.gunFov, aspect: cam.aspect, near: .012, far: 6 }); this.gunCam.updateProjectionMatrix(); this.gunProj.value.copy(this.gunCam.projectionMatrix); cam.layers.enable(1);
    this.onBefore?.(dt);
    this.shadowDyn();
    if (this.pipOn) { const c = this.pipCam ??= new THREE.PerspectiveCamera(8, 1, .2, 120); c.far = this.cam.far; c.fov = this.pipFov || 9; c.updateProjectionMatrix(); this.pipPose?.(c); c.updateMatrixWorld(); r.setRenderTarget(this.pip); r.setClearColor(0, 1); r.clear(true, true, false); r.render(this.scene, c); }
    this.onMirror?.(r);   // 水面倒影（有需要的關卡才掛上）
    r.setRenderTarget(this.rtMain); r.setClearColor(0, 1); r.clear(true, true, false); gl.depthRange(GUN_DEPTH, 1); this.prepass(); r.render(this.scene, cam); gl.depthRange(0, 1);
    this.onParticles?.(this.rtMain);
    const t = this.mShaft.uniforms, seed = (this.frame % 64) / 64;
    if (S.uSunCol.value.lengthSq() === 0) { if (this.shaftOn) { r.setRenderTarget(this.rtShaft2); r.clear(true, false, false); this.shaftOn = false; } } else { this.shaftOn = true; t.tDepth.value = this.rtMain.depthTexture; t.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); t.steps.value = this.q.shafts; t.uLen.value = look.shaftLen ?? 16; t.uLenG.value = look.shaftGunLen ?? t.uLen.value; this.pass(this.mShaft, this.rtShaft); const bx = this.mBox.uniforms; bx.t.value = this.rtShaft.texture; bx.px.value.set(1 / this.rtShaft.width, 1 / this.rtShaft.height); this.pass(this.mBox, this.rtShaft2); }
    const d = this.mDown.uniforms, N = this.q.bloom; let src = this.rtMain;
    for (let i = 0; i < N; i++) { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.karis.value = i === 0 ? 1 : 0; this.pass(this.mDown, this.rtB[i * 2]); src = this.rtB[i * 2]; }
    const u = this.mUp.uniforms; let low = this.rtB[(N - 1) * 2]; for (let i = N - 2; i >= 0; i--) { u.t.value = this.rtB[i * 2].texture; u.tb.value = low.texture; u.px.value.set(1 / low.width, 1 / low.height); u.k.value = .62; this.pass(this.mUp, this.rtB[i * 2 + 1]); low = this.rtB[i * 2 + 1]; }
    const c = this.mComp.uniforms, rot = new THREE.Matrix3().setFromMatrix4(cam.matrixWorld); c.tHdr.value = this.rtMain.texture; c.tDepth.value = this.rtMain.depthTexture; c.tBloom.value = low.texture; c.tShaft.value = this.rtShaft2.texture;
    c.uRe.value.copy(this.first ? rot : this.prevRot).transpose().multiply(rot); this.prevRot.copy(rot); const th = Math.tan(cam.fov * Math.PI / 360); c.uTan.value.set(th * cam.aspect, th); c.uRes.value.set(this.w, this.h); c.uShut.value = this.still ? 0 : .5 * Math.min(1.5, (1 / 60) / Math.max(dt, 1 / 240));
    c.uLo.value.set(...look.tintLo); c.uHi.value.set(...look.tintHi); c.uExp.value = this.ev; c.uSat.value = look.sat; c.uBloom.value = look.bloom; c.uVig.value = look.vignette; c.uGrain.value = look.grain; c.uCa.value = look.ca; c.uSeed.value = seed; c.uDmg.value = look.damage; c.uFade.value = look.fade; c.uDesat.value = look.desat; c.uShaft.value = look.shaft; c.uShaftG.value = look.shaftGun ?? look.shaft * .12; this.pass(this.mComp, this.rtLdr);
    const f = this.mFinal.uniforms; f.t.value = this.rtLdr.texture; f.px.value.set(1 / this.w, 1 / this.h); f.uSharp.value = look.sharpen; this.pass(this.mFinal, null); this.first = false;
  }
}
