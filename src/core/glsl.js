// 共用 GLSL。光照單位：E 是「純白漫射面的輻射亮度」（照度除以 π），烘焙、探針、太陽、點光都用同一單位。
export const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow; precision highp samplerCube;
#define PI 3.14159265359
#define sat(x) clamp(x, 0., 1.)
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// 霧的有效距離：uFogN 公尺以內先薄後濃，近景才留得住對比；0 就是一般的指數霧
uniform float uFogN; float fogD(float d) { return d * d / (d + uFogN + 1e-4); }
`;

export const STATIC_VS = /* glsl */`
precision highp float;
in vec3 position; in vec3 normal; in vec2 uv; in vec2 uv1; in vec4 color;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vW; out vec3 vN; out vec2 vUv; out vec2 vLm; out vec4 vC;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz; vN = normal; vUv = uv; vLm = uv1; vC = color;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// 道具的光烤在頂點上（tools/level/pv.py）：面太零碎，擠進光照貼圖會變成一片片黑三角
export const STATIC_VS_PV = STATIC_VS.replace('in vec4 color;', 'in vec4 color; in vec4 aLE, aLD;').replace('out vec4 vC;', 'out vec4 vC; out vec3 vLE, vLD;').replace('vC = color;', 'vC = color; vLE = aLE.rgb; vLD = aLD.rgb;');

export const LIGHT = /* glsl */`
uniform vec3 uCam; uniform vec3 uSunL, uSunCol; uniform mat4 uSunMat; uniform float uSunRes; uniform sampler2DShadow uSunMap;
uniform mat4 uDynMat; uniform float uDynOn; uniform sampler2DShadow uDynMap;
uniform sampler3D uPr, uPg, uPb; uniform vec3 uPmin, uPinv, uPn;
uniform samplerCube uEnv; uniform vec3 uEnvPos, uEnvMin, uEnvMax; uniform float uEnvK;
uniform int uNL; uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform vec4 uSpot; uniform vec3 uSpotDir;
uniform vec3 uFogCol; uniform vec4 uFogUp; uniform float uFogK, uWater, uBare, uSpotOc; uniform vec3 uSoil; uniform vec4 uGunFill; uniform vec3 uFogB0, uFogB1;
uniform int uNO; uniform vec4 uOcc[8];

// 分支裡一律用不需要梯度的取樣：D3D 遇到要梯度的取樣會把分支攤平，沒走到的那邊也照算
// Castaño 的 9 次取樣 5x5 PCF：沒有雜訊，半影約 2.5 cm，符合 0.6 度日盤在幾公尺內的軟邊
float pcf5(sampler2DShadow m, vec3 q, float res) {
  vec2 uv = q.xy * res, b = floor(uv + .5), st = uv + .5 - b; b = (b - .5) / res;
  vec3 uw = vec3(4. - 3. * st.x, 7., 1. + 3. * st.x), vw = vec3(4. - 3. * st.y, 7., 1. + 3. * st.y);
  vec3 u = vec3((3. - 2. * st.x) / uw.x - 2., (3. + st.x) / uw.y, st.x / uw.z + 2.) / res, v = vec3((3. - 2. * st.y) / vw.x - 2., (3. + st.y) / vw.y, st.y / vw.z + 2.) / res;
  float s = 0.;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) s += uw[i] * vw[j] * textureLod(m, vec3(b + vec2(u[i], v[j]), q.z), 0.);
  return s / 144.;
}
float sunVis(vec3 P, vec3 N) {
  vec3 q = (uSunMat * vec4(P + N * .014, 1.)).xyz; float s = 1.;
  if (all(lessThan(abs(q - .5), vec3(.5)))) s = pcf5(uSunMap, q, uSunRes);
  if (s > .002 && uDynOn > .5) { vec3 d = (uDynMat * vec4(P + N * .02, 1.)).xyz; if (all(lessThan(abs(d - .5), vec3(.498)))) s *= pcf5(uDynMap, d, 1024.); }
  return s;
}
void probe(vec3 P, vec3 N, out vec3 E, out vec3 D) {
  vec3 t = clamp((P - uPmin) * uPinv, 0., 1.); vec3 c = (vec3(t.x, t.z, t.y) * (uPn - 1.) + .5) / uPn;
  vec4 r = texture(uPr, c), g = texture(uPg, c), b = texture(uPb, c);
  E = max(vec3(r.x + dot(r.yzw, N), g.x + dot(g.yzw, N), b.x + dot(b.yzw, N)), vec3(r.x, g.x, b.x) * .12);
  D = (r.yzw * .2126 + g.yzw * .7152 + b.yzw * .0722) / max(lum(vec3(r.x, g.x, b.x)), 1e-4);
}
vec2 envBRDF(float r, float nv) { vec4 q = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
vec3 ggx(vec3 f0, float a, float nh, float nv, float nl, float vh) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; float D = a2 / (d * d); float Vs = .5 / max(mix(2. * nl * nv, nl + nv, a), 1e-3); return (f0 + (1. - f0) * exp2((-5.55473 * vh - 6.98316) * vh)) * (D * Vs * nl); }
vec3 envSample(vec3 P, vec3 R, float rough) {
  vec3 a = (uEnvMax - P) / R, b = (uEnvMin - P) / R, m = max(a, b); float t = min(min(m.x, m.y), m.z); vec3 q = P + R * max(t, 0.) - uEnvPos;
  return textureLod(uEnv, q, sqrt(rough) * 6.).rgb;
}
float occl(vec3 P, vec3 N) { float o = 1.; for (int i = 0; i < uNO; i++) { vec3 d = uOcc[i].xyz - P; float l2 = dot(d, d), r = uOcc[i].w; if (l2 < r * r * 36.) o *= 1. - sat(dot(N, d) / sqrt(l2) * .5 + .5) * sat(r * r / l2) * .85; } return o; }

#ifdef BODY_SHADE
// 槍口火光、爆炸照到人，身後的牆上要有人影：身體用幾段膠囊近似；光源當成直徑約 20 公分的一團火，離牆越遠的部位影子越糊
// 每人六段：第一段是包住全身的大膠囊，光線沒擦到就整個人跳過，牆上大部分像素只付這一次
uniform int uNB, uBL; uniform vec4 uBA[12]; uniform vec3 uBB[12];
vec2 capsule(int i, vec3 P, vec3 l) {
  vec3 ba = uBB[i] - uBA[i].xyz, oa = P - uBA[i].xyz; float od = dot(oa, l), db = dot(ba, l), y = sat((dot(oa, ba) - od * db) / max(dot(ba, ba) - db * db, 1e-4)), t = y * db - od;
  return vec2(length(oa + l * t - ba * y) - uBA[i].w, t);
}
float bodyVis(vec3 P, vec3 l, float d) {
  float s = 1.; for (int b = 0; b < uNB; b++) {
    int j = b * 6; if (capsule(j, P, l).x > 0.) continue;
    for (int i = j + 1; i < j + 6; i++) { vec2 c = capsule(i, P, l); if (c.y > .02 && c.y < d) { float w = .10 * c.y / d + .004; s *= smoothstep(-w, w, c.x); } }
  } return s;
}
#endif

// 霧色跟著視線仰角走：戶外地平線最亮、往上往下都變暗，遠物才會剛好融進天空。室內 uFogUp 全是 1，等於單色
vec3 fogAt(float y) { return uFogCol * (y > 0. ? mix(1., uFogUp.x, smoothstep(0., uFogUp.y, y)) : mix(1., uFogUp.z, smoothstep(0., uFogUp.w, -y))); }
// 視線落在室內盒子（碉堡）裡的那一段不算霧
float fogLen(vec3 P, float d) { vec3 r = P - uCam + 1e-5, a = (uFogB0 - uCam) / r, b = (uFogB1 - uCam) / r, lo = min(a, b), hi = max(a, b); return fogD(d * (1. - .9 * max(min(min(hi.x, hi.y), min(hi.z, 1.)) - max(max(lo.x, lo.y), max(lo.z, 0.)), 0.))); }
struct Surf { vec3 alb; vec3 N; vec3 Ng; float rough; float metal; float ao; float sun; vec3 emi; };
float gF0 = .04;   // 非金屬的正面反射率；黑布的底色只有 .03，照樣給 4% 會比漫射還亮，又冷又像皮衣，所以布料自己調低
vec3 shade(Surf s, vec3 P, vec3 E, vec3 D) {
  vec3 V = uCam - P; float dist = length(V); V /= dist; float nv = abs(dot(s.N, V)) + 1e-3;
  vec3 f0 = mix(vec3(gF0), s.alb, s.metal), df = s.alb * (1. - s.metal); float a = max(s.rough * s.rough, .012);
  float oc = occl(P, s.Ng); vec3 Ea = E * (s.ao * oc);
  vec3 c = df * Ea;
  float dl = length(D); vec3 L = D / max(dl, 1e-3), H = normalize(L + V);
  float aw = min(1., a + .22); c += ggx(f0, aw, sat(dot(s.N, H)), nv, sat(dot(s.N, L)), sat(dot(V, H))) * Ea * sat(dl) * .8;
  vec3 R = reflect(-V, s.N); vec2 br = envBRDF(s.rough, nv);
  // 粗糙面的反射幾乎等於環境光平均，不值得多取一次立方貼圖
  vec3 rf = Ea; if (s.rough <= .78) { float ek = min(lum(E) * uEnvK, 2.5); if (s.rough < .05) ek = max(ek, uWater); rf = envSample(P, R, s.rough) * (ek * s.ao * oc); } c += rf * (f0 * br.x + br.y);
  float nl = dot(s.N, uSunL);
  if (nl > 0. && uSunCol.x > 0. && dot(s.Ng, uSunL) > 0. && s.sun > .01) {
    float v = sunVis(P, s.Ng) * s.sun;
    if (v > .002) { H = normalize(uSunL + V); c += (df * nl + ggx(f0, a, sat(dot(s.N, H)), nv, nl, sat(dot(V, H)))) * uSunCol * v; }
  }
  for (int i = 0; i < uNL; i++) {
    vec3 l = uLP[i].xyz - P; float d2 = dot(l, l), w = sat(1. - d2 * uLP[i].w); if (w <= 0.) continue;
    float ld = sqrt(d2); l /= ld; float n = dot(s.N, l); vec3 k = uLC[i] * (w * w / (d2 + .24 + (i == 0 && uSpot.x > .5 ? uSpot.w : 0.)));
    k *= 1. - uSpotOc * (1. - oc);   // 手電筒、爐火底下也要看得到腳邊的接觸陰影（預設 0＝不加）
    if (i == 0 && uSpot.x > .5) {
      float q = dot(-l, uSpotDir), e = sat((q - uSpot.y) / (uSpot.z - uSpot.y)), g = sat((q - .62) / .38); k *= e * e * e + .30 * e * (1. - .5 * e) + .018 * g * g;
#ifdef VIEWMODEL
      k *= .012;
#endif
    }
#ifdef VIEWMODEL
    else k = mix(vec3(lum(k)), k, .55) * .55;   // 槍口火光離自己的槍只有二、三十公分，照物理算整把槍會變成黃銅色
#elif defined(CLOTH)
    else k *= .45;   // 布料底色為了在暗處看得出暖褐而調亮過，閃光照過去要扣回來：牆亮、人還是深色剪影
#endif
#ifdef BODY_SHADE
    if (uNB > 0 && n > -.12 && ((uBL >> i) & 1) == 1) k *= bodyVis(P, l, ld);
#endif
    float wrap = sat((n + .12) / 1.12) * step(-.2, dot(s.Ng, l)); H = normalize(l + V);
    c += (df * wrap + ggx(f0, a, sat(dot(s.N, H)), nv, sat(n), sat(dot(V, H)))) * k;
  }
  c += s.emi;
  return mix(fogAt(-V.y), c, exp(-fogLen(P, dist) * uFogK));
}
`;

export const TBN = /* glsl */`
mat3 tbn(vec3 N, vec3 p, vec2 uv) {
  vec3 a = dFdx(p), b = dFdy(p); vec2 c = dFdx(uv), d = dFdy(uv); vec3 e = cross(b, N), f = cross(N, a);
  vec3 T = e * c.x + f * d.x, B = e * c.y + f * d.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return mat3(T * k, B * k, N);
}
vec2 nxy(vec2 t) { return t * 2. - 1.; }
vec3 nmap(mat3 T, vec2 n) { return normalize(T * vec3(n, sqrt(max(1. - dot(n, n), .05)))); }
`;

export const LM = /* glsl */`
uniform sampler2D uLm, uLmd; uniform float uLmGain;
vec3 lmE(vec2 t) { return (exp2(texture(uLm, t).rgb * 9.002815) - 1.) / 64. * uLmGain; }
vec3 lmD(vec2 t) { return (texture(uLmd, t).xyz - .5) * 3.; }
`;
export const LM_PV = /* glsl */`
in vec3 vLE, vLD; uniform float uLmGain;
vec3 lmE(vec2 t) { return (exp2(vLE * 9.002815) - 1.) / 64. * uLmGain; }
vec3 lmD(vec2 t) { return (vLD - .5) * 3.; }
`;

export const QUAD_VS = /* glsl */`
precision highp float; out vec2 vUv; void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); vUv = vUv; }`;
