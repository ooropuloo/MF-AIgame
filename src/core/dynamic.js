// 會動的東西（敵兵、第一人稱武器、可動道具）用的材質：環境光來自探針體積，其餘跟靜態場景同一套光照
import * as THREE from 'three';
import { HEAD, LIGHT, TBN } from './glsl.js';

const VS = /* glsl */`
#include <skinning_pars_vertex>
out vec3 vW; out vec3 vN; out vec2 vUv; out vec4 vC; out vec3 vL;
#if defined(CAMO) || defined(CLOTH)
out vec3 vNl;
#endif
#ifdef VIEWMODEL
uniform mat4 uGunProj;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #ifdef USE_INSTANCING
  transformed = (instanceMatrix * vec4(transformed, 1.)).xyz; objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal; vUv = uv; vL = position;
  #if defined(CAMO) || defined(CLOTH)
  vNl = normal.xyz;
  #endif
  #ifdef USE_COLOR_ALPHA
  vC = color;
  #elif defined(USE_COLOR)
  vC = vec4(color, 1.);
  #else
  vC = vec4(1.);
  #endif
  #ifdef VIEWMODEL
  gl_Position = uGunProj * viewMatrix * w;
  #else
  gl_Position = projectionMatrix * viewMatrix * w;
  #endif
}`;
const FS = /* glsl */`${HEAD}${LIGHT}${TBN}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vC; in vec3 vL; out vec4 o;
uniform sampler2D tMap, tNor, tOrm; uniform vec3 uTint; uniform vec4 uAdj; uniform vec3 uFlash; uniform float uAmb, uSunK;
#ifdef SCOPE
uniform sampler2D tPlaster, tGrunge; uniform mat4 modelMatrix;
#endif
#if defined(CAMO) || defined(CLOTH)
in vec3 vNl; uniform sampler2D tGrunge; uniform vec3 uCam0, uCam1, uCam2; uniform vec4 uCamK;
vec3 tri(vec3 q, vec3 w, float b) { return texture(tGrunge, q.zy, b).gba * w.x + texture(tGrunge, q.xz, b).gba * w.y + texture(tGrunge, q.xy, b).gba * w.z; }
#endif
void main() {
  vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng; vec3 alb = uTint; float ro = uAdj.x, me = uAdj.y, ao = 1.; vec3 N = Ng;
  #ifdef SCOPE
    vec4 g = texture(tGrunge, vUv * .8), p = texture(tPlaster, vUv * 1.6); float w = smoothstep(.74, 1.12, vC.r * (.45 + .75 * g.g)); float k = floor(vC.g * 3. + .5);
    alb = mix(vec3(.0075, .0078, .0085), vec3(.105, .102, .098), w * .55) * (.8 + .4 * p.a); ro = mix(.50 + .16 * g.r, .34, w); me = mix(.10, .75, w); ao = vC.a;
    if (k > .5 && k < 1.5) { alb = mix(vec3(.0075), vec3(.040), w) * (.8 + .4 * p.a); ro = .80 - .24 * w; me = 0.; } if (k > 1.5) { alb = vec3(.62); ro = .6; me = 0.; } if (k > 2.5) { alb = vec3(.050, .034, .023); ro = .44; me = .3; }
    if (vC.b > .25) { alb = vec3(.30, .297, .288) * (.7 + .5 * g.r); ro = .28; me = 1.; if (vC.b > .75) alb *= .20; }   // 拋光的外緣、車削的內環
  #else
    #ifdef HAS_MAP
    vec4 c = texture(tMap, vUv); alb = c.rgb * uTint;
    #endif
    #ifdef CAMO
    // 噴漆迷彩：斑塊的形狀取自掃描牆面的剝落（.g 的大塊與黑點）和水痕（.b 的直條），三面投影在車體座標上；白色車號不蓋
    vec3 cw = pow(abs(normalize(vNl)), vec3(5.)); cw /= cw.x + cw.y + cw.z; vec3 c1 = tri(vL * uCamK.x + 3.1, cw, 3.2), c2 = tri(vL * uCamK.x * 1.37 + 7.7, cw, 3.), c3 = tri(vL * uCamK.y, cw, .5); float cn = 1. - smoothstep(.16, .30, lum(c.rgb));
    float k1 = smoothstep(.50, .58, c1.x + (c3.x - .5) * .22), k2 = smoothstep(.50, .58, c2.z + (c3.x - .5) * .22) * (1. - k1 * .7), kd = 1. - smoothstep(.10, .26, c3.x), ks = c3.y - .5, kr = smoothstep(.52, .80, c3.y + (c1.y - .5) * .5) * (1. - cw.y);   // kr：沿著側面往下流的鏽水
    alb *= mix(vec3(1.), mix(mix(uCam0, uCam1, k1), uCam2, k2) * (1. - .55 * kd) * (1. + uCamK.z * ks) * mix(vec3(1.), vec3(.74, .55, .42), kr * uCamK.w), cn);
    #endif
    #ifdef HAS_ORM
    vec3 m = texture(tOrm, vUv).rgb; ro = clamp(m.g * uAdj.x + uAdj.z, .06, 1.); me = m.b * uAdj.y;
    #ifdef ORM_AO
    ao = m.r;
    #endif
    #ifdef CLOTH
    // 布料：粗糙度 .9 以上的才是布（制服、背心、彈匣袋），頭盔、槍、護目鏡不蓋。斑塊取自掃描牆面，投影在身體自己的座標上；褲腳和膝蓋沾牆灰
    float fab = smoothstep(.86, .92, m.g); vec3 cw = pow(abs(normalize(vNl)), vec3(4.)); cw /= cw.x + cw.y + cw.z; vec3 c1 = tri(vL * uCamK.x + 3.1, cw, 3.), c2 = tri(vL * uCamK.x * 1.7 + 7.7, cw, 2.4);
    float k1 = smoothstep(.46, .56, c1.x), k2 = smoothstep(.48, .58, c2.z) * (1. - .7 * k1), ax = abs(vL.x), arm = smoothstep(0., .015, ax - .185 - (1.40 - vL.y) * .30) * step(.86, vL.y);   // 袖子淺、手套深、背心深：分得出穿了幾層，不會是一片黑
    alb *= mix(vec3(1.), mix(mix(uCam0, uCam1, k1), uCam2, k2) * mix(mix(1.18, .74, smoothstep(.96, 1.0, vL.y)), mix(.50, 1.42, smoothstep(.965, .985, vL.y)), arm), fab);
    alb = mix(alb, vec3(.120, .113, .100), uCamK.y * smoothstep(.70, .0, vL.y) * smoothstep(.30, .75, c2.y + .25 * k1));
    #endif
    #endif
    #ifdef HAS_NOR
    N = nmap(tbn(Ng, vW, vUv), nxy(texture(tNor, vUv).rg) * uAdj.w);
    #endif
    #ifdef COLOR_AO
    ao *= vC.r; ro = mix(.96, ro, vC.a);
    #endif
    #ifdef DESAT
    alb = mix(vec3(lum(alb)), alb, DESAT);
    #endif
    #ifdef CLOTH
    gF0 = mix(.04, uCamK.z, fab);
    #endif
  #endif
  vec3 E, D; probe(vW, N, E, D); E = E * uAmb + vec3(.0012, .0016, .0018);
  #ifdef VIEWMODEL
  if (uGunFill.w > 0.) { E += uGunFill.w * vec3(.95, 1., 1.03); D = uGunFill.xyz; }   // 暗處開手電筒時，牆面彈回來照在自己槍上的光；預設 0
  #endif
  #ifdef VIEWMODEL
  // 射手的臉就貼在槍後面：往回反射的面照到的是自己，一片黑；只有側緣的斜面照得到房間，才會亮一條
  vec3 Vd = normalize(uCam - vW); ao *= mix(1., .18, smoothstep(.25, .90, dot(reflect(-Vd, N), Vd)));
  #endif
  vec3 em = uFlash * alb;
  #ifdef CLOTH
  // 布的絨毛在輪廓上會被背後的光勾亮：站在窗前的人，肩膀和頭盔邊緣有一圈亮線；背後暗就沒有
  vec3 Vr = normalize(uCam - vW); float rm = pow(1. - sat(dot(N, Vr)), 2.6); if (rm > .02) em += envSample(vW, normalize(N * .45 - Vr), .42) * (min(lum(E) * uEnvK, 2.5) * rm * uCamK.w * ao);
  #endif
  o = vec4(shade(Surf(alb, N, Ng, ro, me, ao, uSunK, em), vW, E, D), 1.);
  #ifdef SCOPE
  if (vC.b > .75) {   // 車床車出來的環：刀紋繞著光軸走，反光沿半徑方向拉開，變成放射狀的亮暗
    vec3 rad = normalize(mat3(modelMatrix) * vec3(vL.xy, 0.)), acc = vec3(0.); float an = atan(vL.y, vL.x) * .15915494, rr = length(vL.xy) * 1000., st = textureLod(tGrunge, vec2(an * 5., rr * .03), 2.).g * .6 + textureLod(tGrunge, vec2(an * 2., rr * .35), 1.).r * .4;
    for (int i = 0; i < 4; i++) acc += envSample(vW, reflect(-Vd, normalize(N + rad * (float(i) - 1.5) * .40)), .16); o.rgb += acc * vec3(.0092, .0086, .0079) * min(lum(E) * uEnvK, 2.5) * mix(.35, 1.75, smoothstep(.25, .75, st)) * vC.a;
  }
  #endif
  #ifdef VIEWMODEL
  if (uGunFill.w > 0.) {   // 前面那片被照亮的牆，從左上方擦過槍身：金屬邊緣才有高光，不會是一塊剪影
    vec3 V = normalize(uCam - vW), L = normalize(vec3(-.66, .52, -.54) * mat3(viewMatrix)), H = normalize(L + V); float nl = sat(dot(N, L));
    if (nl > 0.) o.rgb += ggx(mix(vec3(.045), alb, me), max(ro * ro, .10), sat(dot(N, H)), max(dot(N, V), .06), nl, sat(dot(V, H))) * uGunFill.w * ao * smoothstep(.84, .52, ro) * vec3(2.6, 2.75, 2.85);
  }
  #endif
}`;

export function dynMaterial(e, opt = {}) {
  const { map, nor, orm, tint = [1, 1, 1], rough = 1, metal = 1, roughAdd = 0, nScale = 1, view = false, scope = false, colorAO = false, ormAO = false, desat, camo, cloth, side = THREE.FrontSide, amb = 1 } = opt, d = {}; if (camo) d.CAMO = 1; if (cloth) d.CLOTH = 1; if (map) d.HAS_MAP = 1; if (nor) d.HAS_NOR = 1; if (orm) d.HAS_ORM = 1; if (view) d.VIEWMODEL = 1; if (scope) d.SCOPE = 1; if (colorAO) d.COLOR_AO = 1; if (ormAO) d.ORM_AO = 1; if (desat !== undefined) d.DESAT = desat.toFixed(3);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, defines: d, side, vertexColors: scope || colorAO, uniforms: { ...e.S, ...e.dynEnv, uGunProj: e.gunProj, tMap: { value: map || null }, tNor: { value: nor || null }, tOrm: { value: orm || null }, uTint: { value: new THREE.Vector3(...tint) }, uAdj: { value: new THREE.Vector4(rough, metal, roughAdd, nScale) }, uFlash: { value: new THREE.Vector3() }, uAmb: { value: amb }, uSunK: { value: view ? .10 : .45 } } });
  m.userData.src = opt; if (scope) { m.uniforms.tPlaster = { value: e.tex.get('plaster') }; m.uniforms.tGrunge = { value: e.tex.get('grunge') }; }
  if (camo) Object.assign(m.uniforms, { tGrunge: { value: e.tex.get('grunge') }, uCam0: { value: new THREE.Vector3(...camo.base) }, uCam1: { value: new THREE.Vector3(...camo.a) }, uCam2: { value: new THREE.Vector3(...camo.b) }, uCamK: { value: new THREE.Vector4(camo.scale, camo.fine, camo.streak, camo.rust) } });
  if (cloth) Object.assign(m.uniforms, { tGrunge: { value: e.tex.get('grunge') }, uCam0: { value: new THREE.Vector3(...cloth.base) }, uCam1: { value: new THREE.Vector3(...cloth.a) }, uCam2: { value: new THREE.Vector3(...cloth.b) }, uCamK: { value: new THREE.Vector4(cloth.scale, cloth.dust, cloth.f0, cloth.rim) } });
  if (view) viewDepth(e, m); return m;
}
/** 第一人稱武器寫進最前面的深度區段：永遠不會插進牆裡，後製也能靠深度認出它。 */
export function viewDepth(e, m) { m.userData.view = true; return m; }
export function markView(e, o) { o.frustumCulled = false; o.layers.set(1); o.onBeforeRender = () => e.gl.depthRange(0, e.GUN_DEPTH * .95); o.onAfterRender = () => e.gl.depthRange(e.GUN_DEPTH, 1); return o; }

export function eyesMaterial(e, map, color) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...e.S, tMap: { value: map }, uC: { value: color } }, vertexShader: 'out vec2 vUv; out vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: HEAD + 'in vec2 vUv; in vec3 vW; out vec4 o; uniform sampler2D tMap; uniform vec3 uC, uCam; uniform float uInvEv, uFogK; void main() { float k = texture(tMap, vUv).r; o = vec4(uC * (k * uInvEv * 2.2 * exp(-fogD(distance(uCam, vW)) * uFogK * .5)), 1.); }' });
  m.color = color; return m;
}
export const depthSkinned = () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, colorWrite: false, side: THREE.DoubleSide, vertexShader: '#include <skinning_pars_vertex>\nvoid main() {\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\ngl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(transformed, 1.); }', fragmentShader: 'out vec4 o; void main() { o = vec4(1.); }' });

export function lensMaterial(e, pip) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...e.S, ...e.dynEnv, uGunProj: e.gunProj, tPip: { value: pip }, uAds: { value: 0 }, uCtr: { value: new THREE.Vector3() }, uRad: { value: .0144 }, uAxis: { value: new THREE.Vector3(0, 0, -1) }, uRet: { value: 1 } }, defines: { VIEWMODEL: 1 },
    vertexShader: VS, fragmentShader: /* glsl */`${HEAD}${LIGHT}
    in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vC; in vec3 vL; out vec4 o; uniform sampler2D tPip; uniform float uInvEv, uAds, uRad, uRet; uniform vec3 uCtr, uAxis;
    float ln(float d, float w) { return 1. - smoothstep(w, w + .0022, abs(d)); }
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vW); vec2 q = vec2(vUv.x * 2. - 1., 1. - vUv.y * 2.); float r = length(q);   // glTF 的 V 由上往下，鏡內畫面由下往上，這裡轉成朝上為正
      // 眼睛偏離光軸時，出瞳的黑影會往反方向滑進來
      vec3 off = V - uAxis * dot(V, uAxis); vec3 X = normalize(cross(vec3(0., 1., 0.), uAxis)), Y = cross(uAxis, X); vec2 ec = vec2(dot(normalize(uCam - uCtr), X), dot(normalize(uCam - uCtr), Y));
      vec2 pq = q - ec * 3.2; float pr = length(pq), eye = 1. - smoothstep(.80, 1.02, pr); vec2 uv = .5 + q * .5 * (1. - .06 * (1. - r * r));
      vec3 img = texture(tPip, uv).rgb * vec3(.95, .90, .86) * eye; float rr = length(q);
      vec2 c = (uv - .5) * 2.; float ret = max(ln(c.x, .0045) * step(.055, abs(c.y)) * step(abs(c.y), .9), ln(c.y, .0045) * step(.055, abs(c.x)) * step(abs(c.x), .9)); ret = max(ret, ln(c.x, .016) * step(.52, abs(c.y)) * step(abs(c.y), .97)); ret = max(ret, ln(c.y, .016) * step(.52, abs(c.x)) * step(abs(c.x), .97));
      for (float i = 1.; i < 5.; i++) { ret = max(ret, ln(c.y + i * .09, .004) * step(abs(c.x), .038 - .004 * i)); ret = max(ret, ln(abs(c.x) - i * .09, .004) * step(abs(c.y), .018)); }
      img *= 1. - ret * eye * .96; float dot0 = 1. - smoothstep(.011, .018, length(c)); img = mix(img, vec3(1.9, .16, .05) * uRet, dot0 * eye);
      vec3 R = reflect(-V, N); vec3 E, D; probe(vW, uAxis, E, D); float el = max(lum(E) + uGunFill.w * .18, .004); vec3 env = envSample(vW, R, .12) * el * uEnvK; float fr = .05 + .95 * pow(1. - sat(dot(N, V)), 4.);
      vec3 coat = mix(vec3(1.0, .52, .16), vec3(.35, .55, 1.0), smoothstep(.2, .9, r)); if (uGunFill.w > 0.) coat = mix(vec3(.62), coat, .5); vec3 glass = env * coat * (.55 + 1.6 * fr) + E * vec3(.10, .045, .014) * (1. - r * r);
      float edge = smoothstep(.86, 1., r); vec3 hip = mix(vec3(lum(glass)), glass, .6) * (.055 - .04 * edge) + vec3(.0004); hip /= 1. + lum(hip) / (uInvEv * .05);   // 沒開鏡時鏡片幾乎是黑的，只有一點鍍膜反光；對著亮窗也不能變成一面鏡子
      vec3 ads = img + env * coat * (.10 * smoothstep(.6, .92, r) + .5 * edge) * fr * 2.; ads = mix(ads, vec3(.10, .068, .042) * el * .85, smoothstep(.88, .97, r) * .8);
      o = vec4(mix(hip, ads, uAds), 1.);
      if (uGunFill.w > 0.) { vec2 k = q / max(r, 1e-3); float arc = smoothstep(.62, .90, r) * smoothstep(1., .93, r) * smoothstep(.25, .95, dot(k, vec2(-.72, .69))) + .45 * smoothstep(.40, .56, r) * smoothstep(.70, .60, r) * smoothstep(.55, .98, dot(k, vec2(.60, -.80))); o.rgb += arc * uGunFill.w * mix(vec3(.050, .062, .078), vec3(.020, .024, .030), uAds); } }` }); return m;   // 鏡片邊緣的兩道弧形反光，跟槍身的輪廓光同一個來源
}
