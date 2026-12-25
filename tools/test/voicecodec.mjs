// 語音編碼來回一次，量失真：node tools/test/voicecodec.mjs
import { pack, unpack } from '../../src/net/voice.js';
const N = 640, R = 16000, st = [0, 0]; let e = 0, s = 0, seq = 0, bytes = 0; const f = i => { const t = i / R, a = .5 + .5 * Math.sin(t * 9); return a * (.32 * Math.sin(6.283 * 180 * t) + .2 * Math.sin(6.283 * 720 * t + 1) + .12 * Math.sin(6.283 * 2300 * t)); };
for (let k = 0; k < 100; k++) { const x = Float32Array.from({ length: N }, (_, i) => f(k * N + i)), p = pack(x, st, seq++), { n, x: y } = unpack(p); bytes += p.length; if (n !== k || y.length !== N) throw new Error('封包對不上'); for (let i = 0; i < N; i++) { e += (x[i] - y[i]) ** 2; s += x[i] ** 2; } }
const snr = 10 * Math.log10(s / e); console.log(`訊噪比 ${snr.toFixed(1)} dB，每秒 ${(bytes / 4 / 1024).toFixed(1)} KB`); if (snr < 18) { console.error('失真太大'); process.exit(1); }
