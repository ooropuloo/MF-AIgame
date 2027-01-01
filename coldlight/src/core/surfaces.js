// 靜態場景的材質。每段只負責算出 Surf，光照在 glsl.js 的 shade()。
import { HEAD, LIGHT, LM, LM_PV, TBN } from './glsl.js';

const BASE = /* glsl */`${HEAD}
#define BODY_SHADE
${LIGHT}${LM}${TBN}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec2 vLm; in vec4 vC; out vec4 o;
uniform sampler2D tPaintA, tPaintN, tPlaster, tBreak, tBrick, tBrickN, tGrunge, tWoodA, tWoodN, tMetalA, tMetalN, tRust, tFloor, tFloorN, tDebris, tDebrisN, tC, tN;
uniform float uTime; uniform int uDbg;
void emit(Surf s) { if (uDbg > 0) { o = vec4(uDbg == 1 ? vC.aaa : uDbg == 2 ? vec3(fract(vUv), 0.) : uDbg == 3 ? s.N * .5 + .5 : uDbg == 4 ? lmE(vLm) * 4. : uDbg == 5 ? lmD(vLm) * .5 + .5 : uDbg == 6 ? s.alb : uDbg == 7 ? vec3(s.rough) : vec3(s.ao), 1.); o.rgb *= .11; return; }
  vec3 D = lmD(vLm); vec3 E = lmE(vLm) * max(.06, 1. + dot(D, s.N - s.Ng)); o = vec4(shade(s, vW, E, D), 1.); }
`;

// 漆面＋灰泥＋露磚三層：距離場決定邊界，頂點色 a 是損壞程度，髒污圖讓邊界不規則
const WALL_FN = /* glsl */`
const vec3 STRIPE = vec3(.028, .055, .085);
uniform float uY0;
Surf wallSurf(vec3 up, vec3 low, float line) {
  // 面對面的兩道牆水平座標相同，剝落的形狀會左右對稱；依朝向錯開取樣位置
  vec3 Ng = normalize(vN); vec2 uv = vUv + vec2(step(.5, -Ng.z) * 4.37 + step(.5, Ng.x) * 7.91 + step(.5, -Ng.x) * 12.53, 0.); float y = vW.y - uY0, dm = vC.a; mat3 T = tbn(Ng, vW, uv);
  vec4 g1 = texture(tGrunge, uv * .29 + .13), g2 = texture(tGrunge, uv * .083 + .41);
  vec4 pa = texture(tPaintA, uv / 1.8), pn = texture(tPaintN, uv / 1.8), pl = texture(tPlaster, uv * .9), bk = texture(tBreak, uv / 1.85 + .37);
  float yy = y + (g1.g - .5) * .012;
  vec3 paint = mix(low, up, smoothstep(line - .003, line + .003, yy));
  float band = smoothstep(line - .043, line - .037, yy) * (1. - smoothstep(line + .037, line + .043, yy)); paint = mix(paint, STRIPE, band * (.86 + .14 * g1.g));
  // 漆的亮度起伏、手汗與水痕：下半部偏髒，天花下緣有往下流的水漬
  float mott = mix(1., .62 + .76 * g2.g, .55) * mix(1., .70 + .6 * pa.a, .85);
  float drip = smoothstep(.45, .95, g1.b) * smoothstep(.35, .8, g2.r) * (.25 + .75 * smoothstep(1.7, 3.3, y));
  float low_d = smoothstep(.55, 0., y) * (.35 + .65 * g1.r);
  paint *= mott * (1. - .42 * drip) * (1. - .5 * low_d); paint = mix(paint, paint * vec3(1.08, .98, .82), drip * .6 + low_d * .5);
  // 低頻遮罩讓剝落成群出現，其餘牆面保持完整；細節圖把邊緣打碎
  float clus = smoothstep(.40, .78, g2.g), peel = max(pa.r + .04, pa.g - .05) + (pl.a - .5) * .12 + (g1.a - .5) * .10, th = mix(.985, .40, smoothstep(.04, .95, dm)) - clus * .20;
  float bare = smoothstep(th - .012, th + .012, peel), rim = smoothstep(th - .075, th, peel) * (1. - bare);
  float crumb = pl.r + pl.g - 1., bth = mix(1.12, .24, smoothstep(.42, 1., dm)) + (g1.g - .5) * .24 + (pl.a - .5) * .05 + crumb * .20, open = bk.r, br = smoothstep(bth - .012, bth + .02, open);
  vec3 plast = vec3(.40, .375, .325) * mix(.62, 1.3, pl.a) * (.72 + .5 * g1.g);
  plast = mix(plast, plast * vec3(1.02, .9, .72), smoothstep(.3, .9, g1.r) * .6) * (1. - uBare);   // uBare：煙燻過的地下室，露出來的灰泥不該是白的
  vec3 alb = mix(paint * (1. + .35 * rim), plast, bare);
  vec2 n = mix(nxy(pn.rg) * mix(.55, 1., rim + .25 * bare), nxy(pl.rg) * .9, bare * .75);
  float rough = mix(mix(.62, .82, pn.b) - .16 * (1. - low_d) * step(yy, line), .93, bare), ao = mix(1., pn.a, .6);
  float hair = smoothstep(.3, .9, pa.b) * (1. - bare); alb *= 1. - .55 * hair;
  alb *= 1. - .45 * smoothstep(bth - .10, bth, open) * (1. - br) * .0;
  float sun = 1.; vec2 gx = dFdx(uv), gy = dFdy(uv);
  if (br > .003) {
    vec3 V = normalize(uCam - vW) * T; vec2 off = -V.xy / max(V.z, .35) * .020; vec2 q = (uv + off) / 1.5; vec4 b = textureGrad(tBrick, q, gx / 1.5, gy / 1.5), bn = textureGrad(tBrickN, q, gx / 1.5, gy / 1.5);
    float open2 = textureGrad(tBreak, (uv + off * .8) / 1.85 + .37, gx / 1.85, gy / 1.85).r, edge = smoothstep(bth, bth + .09, open2); edge = mix(edge, 1., min(.8, uBare * 1.7));
    // 灰泥約兩公分厚，光多半從上面來：洞的上緣把影子投在磚上，下緣沒有，不是整圈描黑
    float roof = textureGrad(tBreak, (uv + off * .8 + vec2(0., .020 + .012 * g1.g)) / 1.85 + .37, gx / 1.85, gy / 1.85).r; edge = mix(edge, 1., .55) * mix(.42, 1., smoothstep(bth - .03, bth + .05, roof));
    vec3 bc = mix(vec3(lum(b.rgb)), b.rgb, 1.15) * vec3(.98, .74, .62) * (.62 + .55 * g1.g); float dust = smoothstep(.35, .8, g2.g + .35 * (1. - b.a)); bc = mix(bc, vec3(.33, .30, .26), dust * .5);
    alb = mix(alb, bc * mix(.35, 1., edge), br); n = mix(n, nxy(bn.rg) * 1.15 + (open2 - open) * 4. * vec2(0.), br); rough = mix(rough, .93, br); ao = mix(ao, bn.a * mix(.45, 1., edge), br); sun = mix(1., smoothstep(bth, bth + .05, open2), br);
  }
  float lw = .012 + .085 * smoothstep(.35, .75, pl.a + crumb * .8) * g1.g, lip = smoothstep(bth - lw, bth - lw * .3, open) * (1. - br); alb = mix(alb, vec3(.47, .44, .385) * mix(.72, 1.12, pl.a) * (1. - uBare), lip * .8);   // 斷面寬窄不一，有些地方幾乎沒有
  if (uBare > 0. && open > bth - .03 && open < bth + .07) {   // 破口的斷面朝洞裡斜：受光那側亮、背光那側暗，不是整圈描黑
    vec2 q = uv / 1.85 + .37, d = vec2(textureGrad(tBreak, q + vec2(.007, 0.), gx / 1.85, gy / 1.85).r, textureGrad(tBreak, q + vec2(0., .007), gx / 1.85, gy / 1.85).r) - open;
    n += d / (length(d) + .03) * smoothstep(bth - .03, bth, open) * (1. - smoothstep(bth + .01, bth + .07, open)) * .42;
  }
  return Surf(alb, nmap(T, n), Ng, rough, 0., ao, sun, vec3(0.));
}`;

export const FRAG = {
  wall: `${WALL_FN} uniform vec3 uUp; void main() { emit(wallSurf(uUp, vC.rgb, 1.5)); }`,
  walltile: `${WALL_FN} uniform vec3 uUp; void main() {
    Surf s = wallSurf(uUp, uUp, -9.); float line = 1.8; vec4 g = texture(tGrunge, vUv * .31 + .2); vec2 pw = texture(tPlaster, vUv * .23).rg; float y = vW.y - uY0;
    if (y < line && y > .0) {
      vec2 q = vUv / .152, c = floor(q), f = q - c; float h = hash12(c), h2 = hash12(c + 71.3);
      float miss = step(1. - pow(vC.a, 1.5) * .8 - .02, h); vec2 e = min(f, 1. - f) * .152; float gr = 1. - smoothstep(.0014, .0026, min(e.x, e.y));
      if (miss < .5) {
        vec2 bv = (1. - smoothstep(.002, .007, e)) * sign(f - .5) * .5; vec3 tc = mix(vC.rgb * 2.4, vec3(.40, .43, .41), step(1.52, c.y * .152 + .2) * .0 + step(.93, h2) * .5) * (.86 + .28 * h2);
        vec3 a = mix(tc, vec3(.10, .095, .08), gr); float d = smoothstep(.35, .85, g.r + .3 * smoothstep(.6, 0., y)); a = mix(a, vec3(.12, .105, .08), d * .65 * (1. - gr));
        float crack = step(.88, h2) * smoothstep(.02, .0, abs(f.x - .3 - .5 * f.y + .1 * sin(f.y * 9.))); a *= 1. - .6 * crack;
        mat3 T = tbn(s.Ng, vW, vUv); vec2 wob = (vec2(h, h2) - .5) * .035 + (pw - .5) * .10;
        s.alb = a; s.N = nmap(T, bv * (1. - gr) + wob); s.rough = mix(mix(.13, .55, d), .9, gr); s.ao = 1. - .4 * gr; s.sun = 1.;
      } else { s.alb *= mix(vec3(.62, .58, .5), vec3(.9), .5); s.ao *= smoothstep(0., .03, min(e.x, e.y)) * .5 + .5; }
    } emit(s); }`,
  ceil: `${WALL_FN} void main() {
    Surf s = wallSurf(vC.rgb, vC.rgb, -9.); vec4 g = texture(tGrunge, vW.xz * .061 + .3), h = texture(tGrunge, vW.xz * .21); float st = smoothstep(.42, .62, g.r + (h.g - .5) * .3) * (1. - smoothstep(.62, .95, g.r + (h.g - .5) * .3) * .7);
    s.alb = mix(s.alb, s.alb * vec3(.62, .50, .34), st * .8); emit(s); }`,
  floor: `uniform float uScale; uniform float uTileK; /*招牌倒影宣告*/ void main() {
    vec3 Ng = vec3(0., 1., 0.); vec2 w = vW.xz; vec2 uv = w / uScale; vec4 a = texture(tFloor, uv), n = texture(tFloorN, uv), g = texture(tGrunge, w * .17), g2 = texture(tGrunge, w * .043 + .2);
    vec4 d = texture(tDebris, w * .5 + .3), dn = texture(tDebrisN, w * .5 + .3); vec4 mc = texture(tGrunge, w * .9);
    vec3 alb = a.rgb * mix(.75, 1.2, g.g) * mix(1., .62, smoothstep(.3, .9, g.r) * .8);
    float dust = smoothstep(.25, .85, g2.g * .6 + vC.r * .75 + (mc.g - .5) * .25); alb = mix(alb, vec3(.30, .28, .25) * (.7 + .5 * mc.g), dust * .55);
    float deb = smoothstep(-.06, .07, d.a * .55 + vC.r * 1.05 - .82 + (g.g - .5) * .35 - a.a * .12);
    vec3 dc = d.rgb * 1.15; alb = mix(alb * (1. - .35 * smoothstep(-.2, .0, d.a * .55 + vC.r * 1.05 - .82) * (1. - deb)), dc, deb);
    vec2 nn = mix(nxy(n.rg), nxy(dn.rg) * 1.25, deb); float rough = mix(mix(n.b, .9, dust * .7), dn.b, deb), ao = mix(n.a, dn.a, deb);
    float h = mix(a.a * .5, .5 + d.a * .5, deb), wet = smoothstep(.35, .72, vC.g + (g.r - .5) * .55 + (.5 - h) * .35), pud = smoothstep(.62, .80, vC.g + (g.r - .5) * .5 + (.35 - h) * .5);
    if (uWater > 0.) { pud = max(pud, smoothstep(.70, .86, vC.g + (g.r - .5) * .28)); alb *= 1. - .45 * pud; }
    float soot = step(vC.a, .995) * smoothstep(.22, .72, (1. - vC.a) * 1.3 + (g.r - .5) * .55 + (mc.g - .5) * .35);   // 頂點 alpha 小於 1＝蓋了一層煤灰
    alb = mix(alb, vec3(.013, .0125, .0135) * (.5 + 1.1 * mc.g), soot * .92); rough = mix(rough, .92, soot * .6);
    alb *= mix(1., .48, wet * .9); rough = mix(rough, .28, wet * .75); rough = mix(rough, .045, pud); nn *= 1. - pud * .97; ao = mix(ao, 1., pud);
    if (uWater > 0. && pud > .01) {   // 淹水的房間：緩慢的水紋＋滴水漣漪，倒影才像水不像玻璃
      vec2 rp = vec2(sin(w.x * 5.1 + w.y * 2.3 + uTime * 1.1) + .6 * sin(w.y * 7.7 - w.x * 3.2 - uTime * 1.6), cos(w.y * 4.7 - w.x * 1.9 + uTime * .9) + .6 * sin(w.x * 8.3 + w.y * 3.1 + uTime * 1.9)) * .0045;
      for (int k = 0; k < 2; k++) { vec2 q = w * (.55 + .23 * float(k)) + float(k) * 7.3, c = floor(q), f = q - c - .5; float hs = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), t = fract(uTime * (.22 + .13 * hs) + hs * 7.); f -= (vec2(hs, fract(hs * 57.3)) - .5) * .3; float l = length(f) + 1e-4, x = l - t * .42; rp += f / l * sin(x * 74.) * exp(-abs(x) * 24.) * (1. - t) * (1. - t) * .085 * step(.35, hs); }
      nn += rp * pud; }
    vec3 N = normalize(vec3(nn.x, sqrt(max(1. - dot(nn, nn), .05)), nn.y));
    vec3 glow = vec3(0.); /*招牌倒影*/ emit(Surf(alb, N, Ng, rough, 0., ao, 1., glow)); }`,
  wood: `void main() {
    vec3 Ng = normalize(vN); vec2 uv = vUv / .762; vec4 a = texture(tWoodA, uv), n = texture(tWoodN, uv), g = texture(tGrunge, vUv * .7 + .1), g2 = texture(tGrunge, vW.xz * .4 + vW.y * .37);
    float th = mix(1.02, .42, vC.a) + (g.g - .5) * .45, bare = smoothstep(th - .03, th + .03, a.r); float dirt = smoothstep(.35, .95, g2.r + .25 * smoothstep(.5, .0, vW.y));
    vec3 paint = vC.rgb * mix(.62, 1.32, a.g) * (1. - .55 * dirt) * mix(vec3(1.), vec3(1.0, .93, .80), g.r * .7), wood = mix(vec3(.10, .078, .058), vec3(.27, .235, .19), a.b);
    vec3 alb = mix(paint, wood, bare); mat3 T = tbn(Ng, vW, uv); emit(Surf(alb, nmap(T, nxy(n.rg) * mix(.7, 1.1, bare)), Ng, mix(.5 + .3 * dirt, .88, bare), 0., a.a, 1., vec3(0.))); }`,
  metal: `uniform float uMetal; void main() {
    vec3 Ng = normalize(vN); vec4 a = texture(tMetalA, vUv), n = texture(tMetalN, vUv), g = texture(tGrunge, vUv * .6 + vW.y * .2); vec3 r = texture(tRust, vUv * .8).rgb;
    float ru = smoothstep(.62 - .45 * vC.a, .80 - .45 * vC.a, a.r * .6 + g.a * .5); vec3 alb = mix(vC.rgb * mix(.7, 1.25, a.g) * (1. - .4 * g.r), r * mix(.45, .9, a.b), ru);
    mat3 T = tbn(Ng, vW, vUv); emit(Surf(alb, nmap(T, nxy(n.rg) * (.35 + ru * .6)), Ng, mix(.42 + .25 * g.r, .92, ru), uMetal * (1. - ru), a.a, 1., vec3(0.))); }`,
  concrete: `void main() { vec3 Ng = normalize(vN); vec4 p = texture(tPlaster, vUv * .8), g = texture(tGrunge, vUv * .5 + .2); mat3 T = tbn(Ng, vW, vUv); emit(Surf(vC.rgb * .8 * mix(.7, 1.25, p.a) * (.65 + .6 * g.g), nmap(T, nxy(p.rg) * 1.2), Ng, .93, 0., 1., 1., vec3(0.))); }`,
  brick: `void main() { vec3 Ng = normalize(vN); vec4 b = texture(tBrick, vUv * .12 + vC.rg * .2), p = texture(tPlaster, vUv * .5), g = texture(tGrunge, vUv * .3); vec3 c = mix(vec3(.165, .098, .074), vec3(.225, .145, .112), g.g) * vC.rgb * mix(.5, 1.4, p.a); c = mix(c, vec3(.36, .335, .295) * mix(.6, 1.2, p.a), smoothstep(.34, .66, g.r + (g.b - .5) * .7) * .8);
    emit(Surf(c, nmap(tbn(Ng, vW, vUv), nxy(p.rg) * 1.4), Ng, .94, 0., .9, 1., vec3(0.))); }`,
  plasterchunk: `void main() { vec3 Ng = normalize(vN); vec4 p = texture(tPlaster, vUv * .7); float f = step(.55, abs(Ng.y)); emit(Surf(vC.rgb * vec3(.80, .77, .70) * mix(.62, 1.3, p.a), nmap(tbn(Ng, vW, vUv), nxy(p.rg) * 1.2), Ng, .95, 0., .55 + .45 * sat(Ng.y * .5 + .6), 1., vec3(0.))); }`,
  paper: `void main() { vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng; vec2 q = vec2(fract(vUv.x * 4.), vUv.y); float k = floor(vUv.x * 4.); vec4 g = texture(tGrunge, vW.xz * 1.7); float l = fract(q.y * (26. + 6. * k)), r = floor(q.y * (26. + 6. * k)); float ink = step(.45, l) * step(l, .75) * step(.1, q.x) * step(q.x, .55 + .37 * hash12(vec2(r, k))) * step(.08, q.y) * step(q.y, .9) * step(.35, hash12(vec2(floor(q.x * 46.), r + k * 40.))); vec3 a = vC.rgb * vec3(.66, .63, .55) * (1. - .5 * ink) * (1. - .55 * smoothstep(.4, .9, g.r));
    emit(Surf(a, Ng, Ng, .85, 0., 1., 1., vec3(0.))); }`,
  prop: `uniform vec3 uPropK; void main() { vec3 Ng = normalize(vN); vec4 c = texture(tC, vUv), n = texture(tN, vUv), g = texture(tGrunge, vW.xz * .35 + vW.y * .31); if (!gl_FrontFacing) Ng = -Ng; float dust = smoothstep(.3, 1., Ng.y) * (.35 + .5 * g.g); vec3 a = c.rgb * vC.rgb * uPropK * (1. - .35 * g.r); a = mix(a, uSoil, dust * .5);   // 積在上面的東西：室內是灰泥粉，戶外是泥土（def.soil）
    emit(Surf(a, nmap(tbn(Ng, vW, vUv), nxy(n.rg)), Ng, mix(max(n.b, .22), .92, dust * .7), n.a * (1. - dust), 1., 1., vec3(0.))); }`,
  emissive: `uniform vec3 uEmi, uEmiA; void main() { vec3 Ng = normalize(vN); emit(Surf(uEmiA, Ng, Ng, .25, 0., 1., 1., uEmi)); }`,
  sign: `uniform vec3 uEmi; uniform sampler2D tSign; void main() { vec3 Ng = normalize(vN); vec3 t = texture(tSign, vUv).rgb; float s = floor(vC.a * 255. + .5), f = s < 254. ? step(.16, hash12(vec2(floor(uTime * 13.), s))) * (.82 + .18 * sin(uTime * 61. + s)) * step(.10, fract(uTime * .11 + s * .37)) : 1.;   // 頂點 alpha 小於 1＝接觸不良，數值當亂數種子
    emit(Surf(vec3(.030), Ng, Ng, .22, 0., 1., 1., t * vC.rgb * uEmi * f)); }`,
  ember: `uniform vec3 uEmi; uniform float uInvEv; void main() { vec3 Ng = normalize(vN); vec2 p = vUv * 1.15; vec4 d = texture(tDebris, p), l = texture(tPlaster, p * 1.7 + .3), g = texture(tGrunge, p * .55 + vec2(0., uTime * .006)); float lump = smoothstep(.12, .78, d.a * .8 + (l.a - .5) * .7), ash = smoothstep(.35, .8, g.g), hot = pow(1. - lump, 1.6) * (.45 + 1.1 * g.b) * (.80 + .20 * sin(uTime * 1.7 + g.r * 11.) * sin(uTime * .9 + g.g * 17.)); vec3 e = uEmi * (hot * 1.25 + .045 * (1. - ash)) + uEmi.x * vec3(.55, .30, .06) * pow(hot, 3.); e *= uInvEv;   // 發光值是「畫面上的亮度」，不跟著曝光變，暗房裡才不會燒成一片白
    emit(Surf(mix(vec3(.002), vec3(.007), ash * lump), nmap(tbn(Ng, vW, vUv), nxy(texture(tDebrisN, p).rg) * 1.4), Ng, .95, 0., 1., 1., e)); }`,
  exit: `void main() { vec3 Ng = normalize(vN); vec2 q = vC.b > .5 ? vW.xy - vec2(15., 2.62) : (vC.xy - .5) * vec2(.52, .20); float b = step(abs(q.x), .245) * step(abs(q.y), .085); float man = step(length(q - vec2(-.11, .045)), .017) + step(abs(q.x + .11 + (q.y) * .35), .017) * step(abs(q.y + .005), .035) + step(abs(q.x - .06), .10) * step(abs(q.y - .0), .012) + step(abs(q.x - .06 - .07 + abs(q.y) * 1.), .02) * step(abs(q.y), .05); vec3 e = mix(vec3(3.4, .10, .05), vec3(3.2, 1.9, 1.7), sat(man)) * b * (.92 + .08 * sin(uTime * 47.)); emit(Surf(vec3(.1), Ng, Ng, .4, 0., 1., 1., e)); }`,
};
// 戶外材質：地面三層（土、落葉、翻泥）依高度混合；scan 是「一張掃描貼圖＋頂點染色」；water 是水窪
Object.assign(FRAG, {
  ground: `uniform sampler2D tSoil, tSoilN, tLeaf, tLeafN, tMud, tMudN; uniform vec4 uPond; void main() {
    vec3 Ng = normalize(vN); vec2 w = vW.xz + vUv; vec4 g = texture(tGrunge, w * .13), g2 = texture(tGrunge, w * .037 + .2);
    vec4 a = texture(tSoil, w / 2.2), an = texture(tSoilN, w / 2.2), l = texture(tLeaf, w / 1.5 + .37), ln = texture(tLeafN, w / 1.5 + .37), m = texture(tMud, w / 1.9 + .61), mn = texture(tMudN, w / 1.9 + .61); l.rgb = min(l.rgb, vec3(.42)) * vec3(.70, .60, .50);
    float lf = smoothstep(-.09, .09, vC.r * 1.25 + (g.g - .5) * .8 + (g2.b - .5) * .55 + l.a * .5 - a.a * .2 - .80), md = smoothstep(-.12, .12, vC.b * 1.35 + (g.r - .5) * .65 + (m.a - max(a.a, l.a * lf)) * .35 - .58);
    vec3 alb = mix(mix(a.rgb, l.rgb, lf), m.rgb, md) * mix(.66, 1.24, g2.g) * mix(.80, 1.12, g.g); vec4 n = mix(mix(an, ln, lf), mn, md); vec2 nn = nxy(n.rg) * mix(1.25, 1.5, md); float h = mix(mix(a.a, l.a, lf), m.a, md);
    float wet = smoothstep(.22, .70, vC.g + (g.r - .5) * .45 + (.5 - h) * .45), pud = smoothstep(.60, .74, vC.g + (g.r - .5) * .22 + (.42 - h) * .50);
    if (uPond.z > 0.) wet = max(wet, 1.25 * smoothstep(.62, .06, vW.y - uPond.w + (g.r - .5) * .34 + (h - .5) * .16) * step(distance(vW.xz, uPond.xy), uPond.z * 1.3));   // 水邊的濕痕，依離水面的高度
    alb *= mix(1., .50, wet) * (1. - .55 * pud);
    float rough = mix(mix(n.b, .36, wet * .75), .035, pud), ao = mix(n.a, 1., pud); nn *= 1. - .985 * pud; vec3 N = normalize(mix(Ng, vec3(0., 1., 0.), pud) + vec3(nn.x, 0., nn.y)); emit(Surf(alb, N, Ng, rough, 0., ao, 1., vec3(0.))); }`,
  scan: `uniform sampler2D tS, tSn; uniform vec2 uScan; void main() {
    vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng; vec4 a = texture(tS, vUv), n = texture(tSn, vUv), g = texture(tGrunge, vW.xz * .37 + vW.y * .29), g2 = texture(tGrunge, vUv * .31 + .3);
    vec3 alb = a.rgb * vC.rgb * 2. * mix(.70, 1.24, g2.g); float d = sat(vC.a * 1.3 + (g.r - .55) * .8 - .12 + .25 * sat(Ng.y) * g.g); alb = mix(alb, alb * vec3(.42, .39, .34) + vec3(.012, .010, .007), d);
    emit(Surf(alb, nmap(tbn(Ng, vW, vUv), nxy(n.rg) * uScan.x), Ng, clamp(n.b * uScan.y, .2, 1.), 0., n.a, 1., vec3(0.))); }`,
  water: `uniform sampler2D tMir; uniform vec2 uMir; uniform vec2 uRes; uniform vec4 uDrop; void main() {
    vec2 w = vW.xz; vec4 g = texture(tGrunge, w * .23); vec2 r = vec2(sin(w.x * 3.1 + w.y * 1.7 + uTime * .8) + .5 * sin(w.y * 6.3 - w.x * 2.2 - uTime * 1.3), cos(w.y * 2.9 - w.x * 1.3 + uTime * .7) + .5 * sin(w.x * 5.7 + w.y * 2.1 + uTime * 1.5)) * .0010 + (texture(tGrunge, w * .9 + uTime * .013).rg - .5) * .0016;
    if (uDrop.w > 0.) { vec2 q = w - uDrop.xy; float d = length(q) + 1e-3, a = uTime - uDrop.z, f = a * .62; r += q / d * sin((d - f) * 46.) * exp(-a * .85) * smoothstep(f + .03, f - .05, d) * smoothstep(f - .62, f - .10, d) * uDrop.w / (1. + d * 1.6); }   // 水滴的漣漪：一圈往外擴
    vec3 V = normalize(uCam - vW), N = normalize(vec3(r.x, 1., r.y)); float fr = .02 + .98 * pow(1. - sat(dot(N, V)), 5.), edge = smoothstep(.02, .22, vC.r + (g.g - .5) * .10); Surf s = Surf(vec3(.030, .026, .018) * (.7 + .5 * g.r), N, vec3(0., 1., 0.), .035, 0., 1., 1., vec3(0.)); vec3 D = lmD(vLm), E = lmE(vLm), c = shade(s, vW, E, D);
    vec3 mud = vec3(.050, .042, .032) * mix(.6, 1.3, g.g) * E;
    if (uMir.x < 1.) c += envSample(vW, reflect(-V, N), .035) * (.30 * (1. - uMir.x) * exp(-fogLen(vW, distance(vW, uCam)) * uFogK));   // 沒開即時倒影時，用環境貼圖映出天光，跟倒影模式的底亮一致
    if (uMir.x > 0.) { vec2 q = gl_FragCoord.xy / uRes; vec3 m = textureLod(tMir, vec2(q.x, 1. - q.y) + r * vec2(5., 7.), 0.).rgb; if (uDrop.w > 0.) m *= 1. + clamp((r.x + r.y) * 34., -.6, .9); c = mix(c, m * (fr * .9 + .34 + uMir.y) + s.alb * E * .5, uMir.x); }
    c = mix(mud, c, smoothstep(.50, .97, edge));   // 岸邊先是濕泥，再過渡到水
    if (edge < .5 * (1. + .5 * (hash12(gl_FragCoord.xy) - .5))) discard; o = vec4(c, 1.); }`,
});
/** 濕地上的招牌倒影：反射方向直接跟每面招牌的平面求交點，查同一張圖集。水窪清楚，濕柏油拉成一條一條。
 *  uSgC＝中心與所屬群組，uSgR＝右方向 xz 與半寬半高，uSgU＝圖集範圍（底、左、寬、高），uSgF＝閃爍種子與雙面。 */
FRAG.floorsign = FRAG.floor.replace('/*招牌倒影宣告*/', 'uniform sampler2D tSign; uniform vec4 uSgC[8], uSgR[8], uSgU[8]; uniform vec2 uSgF[8]; uniform int uSgN; uniform vec3 uSgE;').replace('/*招牌倒影*/', `{
      vec3 V = normalize(vW - uCam); float m = max(wet * .85, pud); vec2 jt = (nxy(n.rg) * .30 + (vec2(mc.r, mc.b) - .5) * .20) * (1. - pud * .97); vec3 Nr = normalize(vec3(jt.x, 1., jt.y)), R = reflect(V, Nr); R.y = abs(R.y) + .001; float fr = .025 + .975 * pow(1. - clamp(dot(-V, Nr), 0., 1.), 5.), rr = mix(.16, .006, pud);
      if (m > .02) for (int i = 0; i < uSgN; i++) { vec4 c = uSgC[i], r = uSgR[i], q = uSgU[i]; vec3 X = vec3(r.x, 0., r.y), Z = vec3(-r.y, 0., r.x); float dn_ = dot(R, Z), s = dot(vW - c.xyz, Z); if (s < 0. && uSgF[i].y < .5) continue; float t = -s / dn_; if (!(t > 0.)) continue;
        vec3 h_ = vW + R * t - c.xyz; vec2 p = vec2(dot(h_, X) / r.z * sign(s), h_.y / r.w); float b = rr * t; vec2 e = vec2(b * .55 / r.z, b * 1.9 / r.w) + .015; vec2 k = smoothstep(1. + e, 1. - e, abs(p)); float a_ = k.x * k.y; if (a_ < .004) continue;
        vec2 u_ = q.xy + q.zw * (clamp(p, -.97, .97) * .5 + .5); float f_ = uSgF[i].x < 254. ? step(.16, hash12(vec2(floor(uTime * 13.), uSgF[i].x))) * (.82 + .18 * sin(uTime * 61. + uSgF[i].x)) * step(.10, fract(uTime * .11 + uSgF[i].x * .37)) : 1.;
        glow += textureLod(tSign, u_, clamp(log2(1. + b * q.z * 2048. / r.z * .7), 0., 6.)).rgb * a_ / (1. + b * 1.2 / r.w) * f_ * (c.w < .5 ? uSgE.x : c.w < 1.5 ? uSgE.y : uSgE.z) * fr * m; } }`);
export const surfaceFrag = (k, pv) => (pv ? BASE.replace(LM, LM_PV) : BASE) + FRAG[k];

/** 戶外的天空：顏色就是霧色（同一個函式），加上畫在遠處的樹林；永遠在最遠處，跟著鏡頭走。 */
export const DOME_VS = 'precision highp float; in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .999995, p.w); }';
export const DOME_FS = /* glsl */`${HEAD}${LIGHT}
in vec3 vD; out vec4 o; uniform sampler2D tFar, tGrunge; uniform vec3 uTree; uniform vec2 uFarE;
void main() { vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))); vec2 q = d.xz / (abs(d.y) + .30); vec3 c = fogAt(d.y) * mix(1., mix(.90, 1.10, textureLod(tGrunge, q * .045 + .1, 2.).g) * mix(.95, 1.05, textureLod(tGrunge, q * .16 + .4, 1.).b), smoothstep(.02, .30, d.y));
  float k = textureLod(tFar, vec2(atan(d.x, -d.z) / 6.2831853 + .5, clamp((el - uFarE.x) / (uFarE.y - uFarE.x), .002, .998)), 0.).r * .25; c = mix(c, uTree, k); c *= 1. + (ign(gl_FragCoord.xy) - .5) * .035; o = vec4(c, 1.); }`;

/** 月夜：漸層夜空、月亮（在平行光的方向）、星星、薄雲，遠樹沿用同一張全景剪影。 */
export const NIGHT_FS = /* glsl */`${HEAD}
in vec3 vD; out vec4 o; uniform sampler2D tFar, tGrunge; uniform vec3 uTree, uSky, uSunL; uniform vec2 uFarE;
void main() { vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))), h = max(d.y, 0.); vec3 c = uSky * mix(vec3(1.35, 1.25, 1.1), vec3(.16, .20, .30), smoothstep(0., .62, sqrt(h)));
  vec2 q = d.xz / (h + .55); float cl = .62 * smoothstep(.46, .86, textureLod(tGrunge, q * .055 + .13, 2.).g * .65 + textureLod(tGrunge, q * .17 + .4, 1.).b * .45) * smoothstep(.02, .22, h); float m = dot(d, uSunL), ang = degrees(acos(clamp(m, -1., 1.)));
  vec3 s = d * 190., i = floor(s); float r = hash12(i.xy + i.z * 17.3), tw = smoothstep(.9965, 1., r); vec3 f = fract(s) - .5; c += tw * smoothstep(.42, .05, length(f)) * vec3(.9, .95, 1.1) * uSky.b * 26. * smoothstep(.05, .35, h) * (1. - cl) * smoothstep(3., 14., ang);
  vec3 glow = uSky * (7. * exp(-ang * .55) + 1.8 * exp(-ang * .10)); c += glow * (.55 + 1.1 * cl) + uSky * cl * .55;
  vec3 X = normalize(cross(vec3(0., 1., 0.), uSunL)), Y = cross(uSunL, X); vec2 mp = vec2(dot(d, X), dot(d, Y)) / .026; float md = smoothstep(1., .95, length(mp)) * step(0., m); float mar = textureLod(tGrunge, mp * .13 + .37, 1.).g * .6 + textureLod(tGrunge, mp * .31 + .1, 0.).r * .4; c = mix(c, vec3(1., .97, .90) * uSky.b * 150. * mix(.42, 1.15, smoothstep(.25, .70, mar)) * (1. - .25 * dot(mp, mp)), md * (1. - .35 * cl));
  float k = textureLod(tFar, vec2(atan(d.x, -d.z) / 6.2831853 + .5, clamp((el - uFarE.x) / (uFarE.y - uFarE.x), .002, .998)), 0.).r; c = mix(c, uTree, clamp(k * 1.15, 0., 1.)); c = mix(c, uTree, smoothstep(-3.5, -9., el)); c *= 1. + (ign(gl_FragCoord.xy) - .5) * .05; o = vec4(c, 1.); }`;

/** 黃昏：西邊桃橘、頭頂淡青，幾抹被夕陽染色的雲；地平線有兩層遠山融在暖霧裡。uSky 是整體亮度。 */
export const DUSK_FS = /* glsl */`${HEAD}
in vec3 vD; out vec4 o; uniform sampler2D tFar, tGrunge; uniform vec3 uTree, uSky, uSunL; uniform float uTime;
void main() { vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))), h = max(d.y, 0.), m = dot(d, uSunL), w = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSunL.xz));
  vec3 lo = mix(vec3(1.25, .74, .52), vec3(1.95, 1.02, .42), w), hi = mix(vec3(.30, .44, .52), vec3(.50, .50, .50), w), c = mix(lo, hi, smoothstep(.10, .92, sqrt(h) * .86));
  vec2 q = d.xz / (h + .30); float a = textureLod(tGrunge, q * vec2(.050, .115) + uTime * .00025, 2.).g * .6 + textureLod(tGrunge, q * vec2(.17, .33) + .4, 1.).b * .4, cl = smoothstep(.44, .74, a) * smoothstep(.03, .16, h);
  c = mix(c, mix(vec3(1.35, .58, .42), vec3(2.1, .95, .45), w) * mix(.85, 1.15, a), cl * .85); c += vec3(1.9, .95, .35) * (exp(-max(1. - m, 0.) * 26.) * .8 + exp(-max(1. - m, 0.) * 900.) * 9.);
  float z = atan(d.x, -d.z); for (int i = 0; i < 2; i++) { float f = float(i), r = 7. - f * 3. + 1.9 * sin(z * (3. + f * 2.) + 1. + f * 2.) + 1.1 * sin(z * (9. + f * 4.) + f) + .35 * sin(z * 41. + f * 9.) * sin(z * 17.); c = mix(c, mix(lo * .62, uTree, .35 + f * .35), smoothstep(r + .12, r - .12, el)); } c = mix(c, uTree, smoothstep(-3.5, -9., el)); c *= uSky; c *= 1. + (ign(gl_FragCoord.xy) - .5) * .03; o = vec4(c, 1.); }`;

/** 城市夜空：低雲被城裡的燈映亮，遠處三層高樓。圖的 R＝暖窗、G＝冷燈、B＝樓的剪影；uCity＝（雲的亮度、窗的亮度、冷燈的亮度），停電時全部歸零。 */
export const CITY_FS = /* glsl */`${HEAD}
in vec3 vD; out vec4 o; uniform sampler2D tFar, tGrunge; uniform vec3 uTree, uSky, uCity; uniform vec2 uFarE; uniform float uTime;
void main() { vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))), h = max(d.y, 0.); vec2 q = d.xz / (h + .35); float cl = textureLod(tGrunge, q * .060 + uTime * .0006, 2.).g * .6 + textureLod(tGrunge, q * .19 + .4, 1.).b * .4;
  vec3 glow = mix(vec3(1.25, .62, 1.05), vec3(.30, .46, .85), smoothstep(.0, .55, h)), c = uSky * (.10 + uCity.x * glow * mix(.45, 1.5, smoothstep(.3, .75, cl)) * mix(1., .16, smoothstep(0., .75, h)));
  vec3 k = textureLod(tFar, vec2(atan(d.x, -d.z) / 6.2831853 + .5, clamp((el - uFarE.x) / (uFarE.y - uFarE.x), .002, .998)), 0.).rgb; vec3 body = mix(c * .42, uTree, k.b * .75); c = mix(c, body, smoothstep(.05, .30, k.b));
  c += k.r * vec3(1., .62, .28) * uCity.y + k.g * vec3(.25, .85, 1.) * uCity.z; c = mix(c, uTree, smoothstep(-2., -10., el)); c *= 1. + (ign(gl_FragCoord.xy) - .5) * .05; o = vec4(c, 1.); }`;

export const GLASS_FRAG = /* glsl */`${HEAD}${LIGHT}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec2 vLm; in vec4 vC; out vec4 o; uniform sampler2D tGrunge;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW); if (dot(N, V) < 0.) N = -N; vec4 g = texture(tGrunge, vW.xy * .9 + vW.z * .7), h = texture(tGrunge, vW.xy * .23 + vW.z * .3);
  float dirt = sat(smoothstep(.35, 1.1, g.r * .6 + h.g * .5) * (.25 + .5 * vC.a) + .07); vec3 E, D; probe(vW - uSunL * .3, N, E, D);
  float fr = .04 + .96 * pow(1. - sat(dot(N, V)), 5.), t = sat(dot(-V, uSunL)); vec3 scat = (uSunCol * (.03 + .22 * pow(t, 8.)) + E) * vec3(.52, .54, .52) * dirt;
  vec3 r = envSample(vW, reflect(-V, N), .05) * fr; float a = sat(dirt * .55 + fr); o = vec4(scat * .6 + r, a);
}`;

export const SKY_FRAG = /* glsl */`${HEAD}
in vec3 vP; out vec4 o; uniform vec3 uSky, uSunL, uSunCol; uniform sampler2D tGrunge;
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), f.x), mix(hash12(i + vec2(0., 1.)), hash12(i + 1.), f.x), f.y); }
float trees(vec2 p, float s, float h) {
  float a = 0., x = p.x * s, i0 = floor(x);
  for (float k = -2.; k <= 2.; k++) { float i = i0 + k, r = hash12(vec2(i, s)), H = h * (.55 + .7 * r), y = p.y / H; if (y > 1.17) continue; float c = i + .5 + (r - .5) * .8 + sin(y * 5. + r * 20.) * .05 * y, w = .055 * (1. - y * .85) / 1.; a = max(a, smoothstep(w, w * .5, abs(x - c)));
    for (float b = 0.; b < 7.; b++) { float yb = .28 + b * .1 + .05 * hash12(vec2(i, b)), sd = mod(b, 2.) * 2. - 1., L = .75 * (1.05 - yb), dy = y - yb, t = (x - c) * sd; float ln = abs(dy - t * (.32 + .3 * hash12(vec2(b, i)))); a = max(a, smoothstep(.016, .006, ln) * step(0., t) * step(t, L)); a = max(a, smoothstep(.03, .0, abs(dy - t * .5 - .05 * vn(vec2(x * 22., y * 30.)))) * step(0., t) * step(t, L * 1.1) * .5 * step(.45, vn(vec2(x * 40., y * 46.)))); } }
  return a; }
void main() {
  vec3 d = normalize(vP + vec3(0., 0., 0.)); float az = atan(d.x, d.z) * 46., y = vP.y + 8.; vec3 c = uSky * .62 * (.92 + .25 * smoothstep(20., -4., y)); float s = max(dot(d, uSunL), 0.); c += uSunCol * (.05 * pow(s, 5.) + .35 * pow(s, 60.));
  c = mix(c, uSky * .30, trees(vec2(az, y + 1.), .20, 17.) * .62); c = mix(c, uSky * .10 + uSunCol * .003, trees(vec2(az + 13., y + 1.5), .115, 13.) * .9); float g = smoothstep(2.6, .2, y + .5 * vn(vec2(az * .3, 1.)) + .25 * vn(vec2(az * 2., 3.))); c = mix(c, uSky * vec3(.30, .29, .25), g * .8); o = vec4(c, 1.); }`;
