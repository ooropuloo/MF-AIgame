import * as THREE from 'three';

/** 裝置回報：錯誤與繪圖狀態送回伺服器的記錄檔（aigame_report.log）。手機沒有主控台可以看，只有這裡查得到原因。 */
const seen = new Set(), t0 = performance.now(); let left = __CLOUD__ ? 20 : 120, stage = '開頁';
/** 公開的雲端版只送錯誤，附上系統、瀏覽器和進行到哪一步；其他步驟和裝置細節都不送 */
const FAULT = new Set(['錯誤', '未處理', '繪圖環境遺失', 'error']), brief = () => `［${/iPhone|iPad|Android|Windows|Macintosh|CrOS|Linux/.exec(navigator.userAgent)?.[0] || '其他'} ${/(CriOS|FxiOS|EdgiOS|SamsungBrowser|Edg|Firefox|Chrome|Version)\/\d+/.exec(navigator.userAgent)?.[0] || ''} ${innerWidth}×${innerHeight}　${__BUILD__}　${stage}］`;
export function report(kind, data = '') {
  if (__SOLO__ || (__CLOUD__ && !FAULT.has(kind))) return; const s = `${kind} ${typeof data === 'string' ? data : JSON.stringify(data)}`.slice(0, __CLOUD__ ? 1200 : 3000); if (left <= 0 || seen.has(s)) return; seen.add(s); left--;
  fetch('report', { method: 'POST', body: `${((performance.now() - t0) / 1000).toFixed(1)}s ${__CLOUD__ ? brief() + ' ' : ''}${s}`, keepalive: true }).catch(() => {});
}
/** 記下目前進行到哪一步，出事時才知道是在哪裡斷的。 */
export const mark = s => { stage = s; report('步驟', s); };
export const where = () => stage;
export function sizes(e) { const c = e.canvas, b = c.getBoundingClientRect(), v = window.visualViewport; return { app: !!navigator.standalone || matchMedia('(display-mode: standalone)').matches, win: [innerWidth, innerHeight, devicePixelRatio], vv: v && [Math.round(v.width), Math.round(v.height), v.scale], scr: [screen.width, screen.height, screen.orientation?.angle ?? window.orientation], cv: [c.width, c.height], box: [b.x, b.y, b.width, b.height].map(Math.round), buf: [e.gl.drawingBufferWidth, e.gl.drawingBufferHeight], rt: [e.w, e.h], vis: document.visibilityState, lost: e.gl.isContextLost() }; }
export function watchErrors() {
  addEventListener('error', e => report('錯誤', `${e.message} ${e.error?.stack || `${e.filename}:${e.lineno}`}`)); addEventListener('unhandledrejection', e => report('未處理', String(e.reason?.stack || e.reason)));
  for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...a) => { f.apply(console, a); report(k, a.map(x => x?.stack || String(x)).join(' ')); }; }
}
export function device(e) {
  const g = e.gl, p = k => g.getParameter(g[k]), x = g.getExtension('WEBGL_debug_renderer_info');
  report('裝置', { ua: navigator.userAgent, gpu: x && g.getParameter(x.UNMASKED_RENDERER_WEBGL), 尺寸: sizes(e), q: e.q, tex: e.tex.fmt?.[0] || 'webp', units: p('MAX_TEXTURE_IMAGE_UNITS'), vunits: p('MAX_VERTEX_TEXTURE_IMAGE_UNITS'), vary: p('MAX_VARYING_VECTORS'), vu: p('MAX_VERTEX_UNIFORM_VECTORS'), fu: p('MAX_FRAGMENT_UNIFORM_VECTORS'), size: p('MAX_TEXTURE_SIZE'), samples: p('MAX_SAMPLES'), ext: g.getSupportedExtensions().map(s => s.replace(/^(WEBGL|EXT|OES)_/, '')).join(' ') });
}
/** 多畫一格，逐一檢查每道繪圖有沒有報錯，再抽樣每張緩衝：平均顏色、壞值（NaN／無限大）比例。 */
export function inspect(e, label) {
  if (__SOLO__ || __CLOUD__) return; const { r, gl } = e, bad = [], real = r.render; let n = 0; if (gl.isContextLost()) return report('檢查', label + '：繪圖環境已遺失'); while (gl.getError()) if (++n > 20) break;
  n = 0; r.render = function (sc, c) { real.call(r, sc, c); n++; const g = gl.getError(), t = r.getRenderTarget(); if (g && bad.length < 8) bad.push([n, g, t ? `${t.width}x${t.height}` : '畫布', sc === e.qs ? '後製' : sc === e.scene ? '場景' : '其他']); };
  try { e.render(1e-4); } catch (err) { report('錯誤', '檢查時 ' + (err?.stack || err)); } finally { r.render = real; }
  const px = new Uint8Array(16 * 8 * 4), avg = () => { let a = [0, 0, 0], k = 0, m = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 127) k++; else { m++; for (let j = 0; j < 3; j++) a[j] += px[i + j]; } return [...a.map(v => m ? Math.round(v / m) : -1), k]; };
  const cv = []; r.setRenderTarget(null); const one = new Uint8Array(4); for (const [x, y] of [[.5, .5], [.2, .3], [.8, .7], [.5, .15], [.1, .9]]) { gl.readPixels(Math.floor(gl.drawingBufferWidth * x), Math.floor(gl.drawingBufferHeight * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); cv.push([...one]); }
  const rt = e.rtProbe ??= new THREE.WebGLRenderTarget(16, 8, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), m = e.mProbe ??= e.post(`uniform sampler2D t; bool bad(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; } void main() { vec3 c = textureLod(t, vUv, 0.).rgb; o = bad(c.r) || bad(c.g) || bad(c.b) ? vec4(0., 0., 0., 1.) : vec4(c / (1. + max(c, 0.)), 0.); }`, { t: { value: null } }), out = {};
  const N = e.q.bloom; for (const [k, t] of Object.entries({ 主畫面: e.rtMain.texture, 深度: e.rtMain.depthTexture, 光暈首: e.rtB[0].texture, 光暈末: e.rtB[(N - 1) * 2].texture, 光暈合: e.rtB[1].texture, 光束: e.rtShaft2.texture, 成像: e.rtLdr.texture })) { m.uniforms.t.value = t; e.pass(m, rt); r.readRenderTargetPixels(rt, 0, 0, 16, 8, px); out[k] = avg(); }
  r.setRenderTarget(null); report('檢查', { label, 尺寸: sizes(e), 曝光: +e.ev?.toFixed(3), 淡入: +e.look.fade.toFixed(2), 繪圖次數: n, 報錯: bad, 畫布: cv, ...out, 另: gl.getError(), 記憶體: r.info.memory, 著色器: r.info.programs?.length });
}
