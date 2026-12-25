import * as THREE from 'three';
import { readGLB, SRC, OUT, bodyRig, pack, J } from './rig.mjs';
const N = 32, verbose = process.argv.includes('-v');
const rig = bodyRig(await readGLB(SRC.body)), T = n => rig.rest[J[n]];
const legLen = (h, k, a) => h.distanceTo(k) + k.distanceTo(a);
const tLeg = legLen(T('LeftUpLeg'), T('LeftLeg'), T('LeftFoot')), yaw = v => Math.atan2(v.x, v.z);

const NAMES = {
  mixamo: { hips: 'Hips', chest: 'Spine2', head: 'Head', L: ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase'], R: ['RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] },
  ue: { hips: 'pelvis', chest: 'spine_03', head: 'Head', L: ['thigh_l', 'calf_l', 'foot_l', 'ball_l'], R: ['thigh_r', 'calf_r', 'foot_r', 'ball_r'] },
};
const clean = n => n.replace(/^mixamorig:/, '').replace(/_\d+$/, m => (/_0\d$/.test(m) ? m : ''));

/** 骨架取樣器：回傳時間 t 時每根骨頭的位置，以及相對綁定姿勢的世界旋轉差量（＝蒙皮矩陣的旋轉）。 */
class Source {
  constructor(doc, names) {
    this.root = doc.getRoot(); this.nodes = this.root.listNodes(); this.ix = new Map(this.nodes.map((n, i) => [n, i])); this.parent = new Int32Array(this.nodes.length).fill(-1);
    this.nodes.forEach((n, i) => n.listChildren().forEach(c => { this.parent[this.ix.get(c)] = i; }));
    this.order = []; const seen = new Set(), visit = i => { if (i < 0 || seen.has(i)) return; visit(this.parent[i]); seen.add(i); this.order.push(i); }; this.nodes.forEach((_, i) => visit(i));
    const skin = this.root.listSkins()[0], e = []; this.bind = new Map(); this.names = names;
    skin.listJoints().forEach((j, k) => { const M = new THREE.Matrix4().fromArray(skin.getInverseBindMatrices().getElement(k, e)); this.bind.set(clean(j.getName()), { node: this.ix.get(j), ibm: M, at: new THREE.Vector3().setFromMatrixPosition(M.clone().invert()) }); });
    this.world = this.nodes.map(() => new THREE.Matrix4());
    const b = n => this.bind.get(n).at; this.scale = tLeg / legLen(b(names.L[0]), b(names.L[1]), b(names.L[2])); this.hipHalf = Math.abs(b(names.L[0]).x - b(names.R[0]).x) / 2;
  }
  clip(name) {
    const a = this.root.listAnimations().find(x => x.getName() === name); if (!a) throw Error('缺少動作 ' + name);
    const ch = a.listChannels().map(c => { const s = c.getSampler(); return { node: this.ix.get(c.getTargetNode()), path: c.getTargetPath(), t: s.getInput().getArray(), v: s.getOutput().getArray(), step: s.getInterpolation() === 'STEP', norm: s.getOutput() }; });
    return { ch, dur: Math.max(...ch.map(c => c.t[c.t.length - 1])) };
  }
  pose(clip, time) {
    const L = this.nodes.map(n => ({ t: n.getTranslation(), r: n.getRotation(), s: n.getScale() })), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
    for (const c of clip.ch) {
      let i = 0; while (i < c.t.length - 2 && c.t[i + 1] <= time) i++;
      const j = Math.min(i + 1, c.t.length - 1), u = j === i ? 0 : Math.min(1, Math.max(0, (time - c.t[i]) / (c.t[j] - c.t[i]))), a = c.norm.getElement(i, []), b = c.norm.getElement(j, []);
      if (c.path === 'rotation') L[c.node].r = q0.fromArray(a).slerp(q1.fromArray(b), u).normalize().toArray(); else if (c.path === 'translation') L[c.node].t = a.map((x, k) => x + (b[k] - x) * u); else if (c.path === 'scale') L[c.node].s = a.map((x, k) => x + (b[k] - x) * u);
    }
    for (const i of this.order) { this.world[i].compose(new THREE.Vector3(...L[i].t), new THREE.Quaternion(...L[i].r), new THREE.Vector3(...L[i].s)); if (this.parent[i] >= 0) this.world[i].premultiply(this.world[this.parent[i]]); }
    const M = new THREE.Matrix4(), out = {};
    for (const n of [this.names.hips, this.names.chest, this.names.head, ...this.names.L, ...this.names.R]) { const b = this.bind.get(n), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); M.multiplyMatrices(this.world[b.node], b.ibm).decompose(p, q, s); out[n] = { at: new THREE.Vector3().setFromMatrixPosition(this.world[b.node]), q }; }
    return out;
  }
}
const [bamen, ual] = await Promise.all([readGLB(SRC.bamen).then(d => new Source(d, NAMES.mixamo)), readGLB(SRC.ual1).then(d => new Source(d, NAMES.ue))]);
if (verbose) for (const [k, s] of [['bamen', bamen], ['ual', ual]]) { const b = n => s.bind.get(n).at.toArray().map(v => v.toFixed(3)).join(','); console.log(k, 'scale', s.scale.toFixed(3), 'hips', b(s.names.hips), 'L', s.names.L.map(b).join(' | '), 'chest', b(s.names.chest)); }

// dir：動作本身的行進方向（0 前、+90 左）；set：stand／crouch
const CLIPS = [
  ['walkF', bamen, 'mocap_walk_F@1.1733', 0, 'stand'], ['walkB', bamen, 'mocap_walk_B@0.7285', 180, 'stand'], ['walkL', bamen, 'mocap_walk_L@0.7455', 90, 'stand'], ['walkR', bamen, 'mocap_walk_R@0.7148', -90, 'stand'],
  ['jogF', bamen, 'mocap_jog_F@1.7529', 0, 'stand'], ['jogB', bamen, 'mocap_jog_B@1.3664', 180, 'stand'], ['runF', bamen, 'mocap_run_F@2.8652', 0, 'stand'], ['sprintF', ual, 'Jog_Fwd_Loop', 0, 'stand'],
  ['crouchF', bamen, 'mocap_crouch_F@0.6906', 0, 'crouch'], ['crouchB', bamen, 'mocap_crouch_B@0.5448', 180, 'crouch'], ['crouchL', bamen, 'mocap_crouch_L@0.6225', 90, 'crouch'], ['crouchR', bamen, 'mocap_crouch_R@0.6382', -90, 'crouch'],
];
const clips = [];
for (const [id, src, name, dir, set] of CLIPS) {
  const c = src.clip(name), n = src.names, s = src.scale, d = new THREE.Vector3(Math.sin(dir * Math.PI / 180), 0, Math.cos(dir * Math.PI / 180)), M = 96, fr = [];
  for (let i = 0; i < M; i++) fr.push(src.pose(c, c.dur * i / M));
  const tFoot = k => T(k === 'L' ? 'LeftToeBase' : 'RightToeBase').clone().sub(T(k === 'L' ? 'LeftFoot' : 'RightFoot')), widen = Math.abs(T('LeftUpLeg').x) - s * src.hipHalf;
  const mean = new THREE.Vector3(); for (const f of fr) mean.add(f[n.hips].at); mean.divideScalar(M);
  const side = {};
  for (const k of ['L', 'R']) {
    const [, kn, an, ba] = n[k], bA = src.bind.get(an).at, bB = src.bind.get(ba).at, sgn = k === 'L' ? 1 : -1;
    const align = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw(bB.clone().sub(bA)) - yaw(tFoot(k)));
    side[k] = fr.map(f => {
      const ball = f[ba].at.clone().sub(mean); ball.x = ball.x * s + sgn * widen; ball.z *= s; ball.y = (f[ba].at.y - bB.y) * s;
      const heelLocal = new THREE.Vector3(bA.x - bB.x, 0, bA.z - bB.z).multiplyScalar(1.35), heel = heelLocal.applyQuaternion(f[an].q).multiplyScalar(s); heel.add(ball);
      return { ball, heel, foot: f[an].q.clone().multiply(align), toe: f[ba].q.clone().multiply(align), knee: f[kn].at.clone().sub(f[n[k][0]].at).multiplyScalar(s) };
    });
  }
  // 著地：腳跟或前掌貼地，而且正往行進反方向移動
  const info = {};
  for (const k of ['L', 'R']) {
    const S = side[k], low = Math.min(...S.map(f => Math.min(f.ball.y, f.heel.y))), vel = S.map((f, i) => { const a = S[(i + 1) % M], b = S[(i + M - 1) % M]; const p = (x, y) => x.ball.clone().add(x.heel).sub(y.ball).sub(y.heel).multiplyScalar(0.5).dot(d) / (2 * c.dur / M); return p(a, b); });
    const h = S.map(f => Math.min(f.ball.y, f.heel.y) - low); info[k] = { low, vel, h };
  }
  const vs = ['L', 'R'].flatMap(k => info[k].vel.filter((v, i) => info[k].h[i] < 0.02 && v < 0).map(v => -v)).sort((a, b) => a - b), speed = vs[vs.length >> 1];
  for (const k of ['L', 'R']) { const raw = info[k].vel.map((v, i) => (info[k].h[i] < 0.035 && v < -0.35 * speed ? 1 : 0)); info[k].on = raw.map((_, i) => { let a = 0; for (let o = -2; o <= 2; o++) a += raw[(i + o + M) % M]; return a >= 3 ? 1 : 0; }); }
  const start = k => { const o = info[k].on; let best = 0, bl = 0; for (let i = 0; i < M; i++) if (o[i] && !o[(i + M - 1) % M]) { let l = 0; while (l < M && o[(i + l) % M]) l++; if (l > bl) { bl = l; best = i; } } return [best, bl]; };
  const [l0, ll] = start('L'), [r0, rl] = start('R'), half = ((r0 - l0 + M) % M) / M;
  clips.push({ id, set, dir, dur: c.dur, speed, stride: speed * c.dur, half, duty: [ll / M, rl / M], fr, side, info, l0, mean, src });
  if (verbose) console.log(id.padEnd(8), 'dur', c.dur.toFixed(2), 'v', speed.toFixed(2), 'stride', (speed * c.dur).toFixed(2), 'half', half.toFixed(2), 'duty', (ll / M).toFixed(2), (rl / M).toFixed(2), 'hipY', (Math.min(...fr.map(f => f[n.hips].at.y)) * s).toFixed(3), (Math.max(...fr.map(f => f[n.hips].at.y)) * s).toFixed(3), 'low', info.L.low.toFixed(3), info.R.low.toFixed(3), 'liftBall', Math.max(...side.L.map(f => f.ball.y)).toFixed(2), 'footX', side.L.reduce((a, f) => a + f.ball.x / M, 0).toFixed(3), side.R.reduce((a, f) => a + f.ball.x / M, 0).toFixed(3));
}

// ---------- 對齊相位、鏡像平均、落地校平 ----------
const Y = new THREE.Vector3(0, 1, 0), W = 7 + 12 * 2 + 4, bob = { sprintF: 0.5 };
const near = (q, r) => (q.dot(r) < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q);
function phaseAt(c, phi) {
  phi = (phi % 1 + 1) % 1; const n = c.src.names, s = c.src.scale, M = c.fr.length, x = ((c.l0 / M + (phi < 0.5 ? phi * 2 * c.half : c.half + (phi - 0.5) * 2 * (1 - c.half))) % 1) * M, i = Math.floor(x) % M, j = (i + 1) % M, u = x - Math.floor(x);
  const V = (a, b) => a.clone().lerp(b, u), Q = (a, b) => a.clone().slerp(b, u), low = Math.min(c.info.L.low, c.info.R.low), h = V(c.fr[i][n.hips].at, c.fr[j][n.hips].at), foot = k => ({ ball: V(c.side[k][i].ball, c.side[k][j].ball), foot: Q(c.side[k][i].foot, c.side[k][j].foot), toe: Q(c.side[k][i].toe, c.side[k][j].toe), on: c.info[k].on[i] * (1 - u) + c.info[k].on[j] * u });
  const o = { hip: new THREE.Vector3((h.x - c.mean.x) * s, (c.mean.y + (h.y - c.mean.y) * (bob[c.id] ?? 1)) * s - low, (h.z - c.mean.z) * s), hq: Q(c.fr[i][n.hips].q, c.fr[j][n.hips].q), chest: Q(c.fr[i][n.chest].q, c.fr[j][n.chest].q), L: foot('L'), R: foot('R') };
  o.L.ball.y -= low; o.R.ball.y -= low; return o;
}
const mq = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w), mv = v => new THREE.Vector3(-v.x, v.y, v.z), mf = f => ({ ball: mv(f.ball), foot: mq(f.foot), toe: mq(f.toe), on: f.on });
const mirror = o => ({ hip: mv(o.hip), hq: mq(o.hq), chest: mq(o.chest), L: mf(o.R), R: mf(o.L) });
const mixQ = (a, b) => a.clone().slerp(near(b, a), 0.5), mixF = (a, b) => ({ ball: a.ball.clone().lerp(b.ball, 0.5), foot: mixQ(a.foot, b.foot), toe: mixQ(a.toe, b.toe), on: (a.on + b.on) / 2 });
const mix = (a, b) => ({ hip: a.hip.clone().lerp(b.hip, 0.5), hq: mixQ(a.hq, b.hq), chest: mixQ(a.chest, b.chest), L: mixF(a.L, b.L), R: mixF(a.R, b.R) });
const PAIR = { walkL: 'walkR', walkR: 'walkL', crouchL: 'crouchR', crouchR: 'crouchL' }, byId = Object.fromEntries(clips.map(c => [c.id, c])), toeRest = T('LeftToeBase').y, data = [], meta = [];
const pitchOf = q => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.asin(-f.y); }, med = a => a.sort((x, y) => x - y)[a.length >> 1];
for (const c of clips) {
  const p = byId[PAIR[c.id] ?? c.id], fr = Array.from({ length: N }, (_, i) => mix(phaseAt(c, i / N), mirror(phaseAt(p, i / N + 0.5)))), d = new THREE.Vector3(Math.sin(c.dir * Math.PI / 180), 0, Math.cos(c.dir * Math.PI / 180));
  let stride = 0;
  for (const k of ['L', 'R']) {
    const on = fr.map(f => f[k].on > 0.5), run = []; for (let i = 0; i < N; i++) if (on[i] && on[(i + 1) % N] && on[(i + 3) % N] && on[(i + N - 3) % N]) run.push(i);
    const mid = run.length ? run : [...on.keys()].filter(i => on[i]);
    // 支撐中期腳掌一定要平貼地面，把來源的固定偏差扣掉；衝刺是前掌著地，腳跟本來就離地，不能校平
    const dy = med(mid.map(i => fr[i][k].ball.y)) - toeRest, dp = c.id === 'sprintF' ? 0 : med(mid.map(i => pitchOf(fr[i][k].foot))), fix = new THREE.Quaternion();
    for (const f of fr) { const side = new THREE.Vector3(1, 0, 0).applyQuaternion(f[k].foot).setY(0).normalize(); f[k].foot.premultiply(fix.setFromAxisAngle(side, -dp)); f[k].ball.y = Math.max(f[k].ball.y - dy, toeRest);
      // 來源離地前腳掌幾乎垂直，靴子模型沒有趾關節折線，超過 35 度的部分減半才自然
      const over = pitchOf(f[k].foot) - 0.61; if (over > 0) f[k].foot.premultiply(fix.setFromAxisAngle(side, -over * 0.5)); }
    stride += med(mid.map(i => (fr[(i + N - 1) % N][k].ball.dot(d) - fr[(i + 1) % N][k].ball.dot(d)) * N / 2)) / 2;
    if (verbose) console.log(c.id.padEnd(8), k, 'dy', dy.toFixed(3), 'dpitch', (dp * 57.3).toFixed(1), 'on', on.map(x => +x).join(''));
  }
  // 觸地起點：以平均後的旗標為準
  for (const f of fr) data.push(f.hip.x, f.hip.y, f.hip.z, ...near(f.hq, new THREE.Quaternion()).toArray(), ...['L', 'R'].flatMap(k => [...f[k].ball.toArray(), ...near(f[k].foot, new THREE.Quaternion()).toArray(), ...near(f[k].toe, new THREE.Quaternion()).toArray(), f[k].on]), ...near(f.chest, new THREE.Quaternion()).toArray());
  meta.push({ id: c.id, set: c.set, dir: c.dir, dur: +c.dur.toFixed(4), stride: +stride.toFixed(4), speed: +(stride / c.dur).toFixed(3), hip: +(fr.reduce((a, f) => a + f.hip.y, 0) / N).toFixed(4) });
}
const bytes = pack(`${OUT}/moves.bin`, { v: 1, frames: N, width: W, clips: meta }, { frames: Float32Array.from(data) });
console.log('moves.bin', (bytes / 1024 | 0) + 'KB'); for (const m of meta) console.log(JSON.stringify(m));
