// 多人比賽的介面：隊伍名單或排名、頭上的名字、波次橫幅、倒地提示、擊倒訊息、連線狀態。
import * as THREE from 'three';
import { h } from '../ui/hud.js'; import { icon } from '../ui/icons.js';
import { CSS, F, MODES, SIDES } from './proto.js';
const COARSE = matchMedia('(pointer: coarse)').matches, clock = s => `${s / 60 | 0}:${String(Math.ceil(s % 60) % 60).padStart(2, '0')}`, left = end => Math.max(0, (end - performance.now()) / 1000);

export class MatchHud {
  constructor(m) {
    const g = this.g = m.g, el = this.el = h('<div class="nh"><div class="tags"></div><div class="tm"></div><div class="fd"></div><div class="wv"><b></b><span></span></div><div class="fell"><b></b><span></span></div><div class="ms"></div><div class="lk">連線中斷，重新連線中</div></div>'); this.m = m; g.hud.hud.append(el); const $ = s => el.querySelector(s);
    Object.assign(this, { tags: $('.tags'), tm: $('.tm'), fd: $('.fd'), wv: $('.wv'), dn: $('.fell'), lk: $('.lk'), tag: new Map(), rows: new Map(), v: new THREE.Vector3(), t: 0 }); document.body.classList.add('online'); g.hud.el.obs.textContent = `${MODES[m.mode]}　${g.def.title}`; this.lt = this.lk.textContent; g.hud.el.obt.textContent = ''; if (g.touch.b.mic) g.touch.b.mic.style.visibility = '';
  }
  close() { this.el.remove(); document.body.classList.remove('online'); this.g.goal = null; if (this.g.touch.b.mic) this.g.touch.b.mic.style.visibility = 'hidden'; }
  banner(a, b) { this.wv.children[0].textContent = a; this.wv.children[1].textContent = b; this.wv.classList.remove('on'); void this.wv.offsetWidth; this.wv.classList.add('on'); }
  /** 跟語音隊友的對話，像聊天訊息疊在左下角：同一個 key 是同一則，字會越來越長；before 讓晚到的那則排在前面 */
  chat(key, id, t, before) {
    const L = this.ms ??= this.el.querySelector('.ms'); let p = [...L.children].find(e => e.dataset.k === key); if (!p) { p = h('<p><b></b><span></span></p>'); p.dataset.k = key; p.children[0].textContent = (id === this.m.me ? '你' : this.m.name(id)) + '：'; p.children[0].style.color = this.m.css(id); L.insertBefore(p, [...L.children].find(e => e.dataset.k === before) ?? null); while (L.children.length > (COARSE ? 3 : 4)) L.firstChild.remove(); }
    p.children[1].textContent = t; p.classList.remove('old'); clearTimeout(p.t1); clearTimeout(p.t2); const ms = 6000 + t.length * 120; p.t1 = setTimeout(() => p.classList.add('old'), ms); p.t2 = setTimeout(() => p.remove(), ms + 500);
  }
  fallen(on) { this.dn.classList.toggle('on', on); this.g.hud.hud.classList.toggle('down', on); }
  feed(a, b, head) { const p = document.createElement('p'), who = id => { const s = document.createElement('b'); s.textContent = id === this.m.me ? '你' : this.m.name(id); s.style.color = this.m.css(id); return s; }; if (a && a !== b) p.append(who(a), head ? ' 爆頭 ' : ' 擊倒 ', who(b)); else p.append(who(b), ' 倒下了'); this.fd.prepend(p); setTimeout(() => p.remove(), 4200); while (this.fd.children.length > 3) this.fd.lastChild.remove(); }
  lose(id) { this.tag.get(id)?.remove(); this.tag.delete(id); }
  goal(t) { if (this.gt !== t) { this.gt = t; this.g.hud.el.obt.textContent = t; } }
  // ------------------------------------------------------------ 每格
  update(dt) {
    const { m, g } = this; for (const q of m.dir.mates) this.name(q); if ((this.t -= dt) > 0) return; this.t = .12; const cut = !m.net.link.open || performance.now() - m.net.link.heard > 3000; this.lk.textContent = cut ? this.lt : '房主暫時離開，任務先停著'; this.lk.classList.toggle('on', cut || !!m.held);
    this[m.mode](); const f = m.fell; if (!f) return; const s = Math.ceil(f.t), [a, b] = this.dn.children;
    if (m.duel) { a.textContent = f.by && f.by !== m.me ? `${m.name(f.by)}擊倒了你` : '倒下了'; b.textContent = `${s} 秒後重生`; } else if (f.out) { a.textContent = '陣亡'; b.textContent = m.mode === 'team' ? '隊友走到下一個檢查點，你就回來' : '這一波守住就回來'; } else { const up = m.dir.mates.some(q => !q.dead && !(q.flags & F.AWAY)); a.textContent = '倒地'; b.textContent = up ? `隊友 ${s} 秒內可以救你` : m.mode === 'team' ? '回到上一個檢查點' : '自動修復中'; }
  }
  /** 頭上的名字。隊友隔著牆也看得到；對戰的對手只有準星附近、而且真的看得見才顯示。 */
  name(q) {
    let e = this.tag.get(q.id); if (!e) { e = h(`<div class="tg"><b></b><span class="mi">${icon('mic')}</span><i><u></u></i></div>`); e.style.setProperty('--c', q.css); e.children[0].textContent = q.name; this.tags.append(e); this.tag.set(q.id, e); }
    const g = this.g, c = g.e.cam, v = this.v, rival = this.m.duel && !this.m.ally(q.id), low = q.dead && !this.m.duel; if (low) q.lies(v).y += .5; else v.set(q.pos.x, q.pos.y + (q.crouch > .5 ? 1.42 : 2.02), q.pos.z); v.project(c); const x = v.x, y = v.y, on = v.z < 1 && Math.abs(x) < 1 && Math.abs(y) < 1 && (this.m.duel && !rival ? !q.dead : rival ? !q.dead && q.los && !(q.snipe && q.d > 20) && Math.hypot(x * c.aspect, y) < .34 : !(q.flags & F.OUT)); if (e.hidden === on) e.hidden = !on; if (!on) return;
    e.style.transform = `translate(${((x * .5 + .5) * innerWidth) | 0}px, ${((-y * .5 + .5) * innerHeight) | 0}px) translate(-50%, -100%)`; e.style.opacity = rival ? 1 : q.los || low ? .95 : .5; const tk = !!this.talk(q.id); if (e.tk !== tk) { e.tk = tk; e.classList.toggle('talk', tk); } if (e.hp !== q.hp) { e.hp = q.hp; e.querySelector('u').style.transform = `scaleX(${Math.min(1, q.hp / 100)})`; } if (e.low !== low) { e.low = low; e.classList.toggle('low', low); e.children[0].textContent = low ? `${q.name}　倒地` : q.name; }
  }
  /** 名單的一列：顏色、名字、講話時的麥克風、右邊的字、血條 */
  row(id, name, t, hp, cls, c = this.m.css(id)) {
    let r = this.rows.get(id); if (!r) { r = h(`<p><i></i><b></b><span class="mi">${icon('mic')}</span><em></em><s><u></u></s></p>`); r.style.setProperty('--c', c); this.rows.set(id, r); this.tm.append(r); } const [, b, , e, s] = r.children, put = (k, v, f) => { if (r[k] !== v) { r[k] = v; f(v); } }; put('nm', name, v => { b.textContent = v; }); put('tx', t, v => { e.textContent = v; }); put('hp', hp, v => { s.hidden = v === null; s.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v / 100))})`; }); put('cl', cls, v => { r.className = v; }); return r;
  }
  only(ids) { for (const [id, r] of this.rows) if (!ids.has(id)) { r.remove(); this.rows.delete(id); } }
  /** 講話中；自己的麥克風開著但沒講話時，圖示是暗的 */
  talk(id) { const v = this.m.net.voice; return v?.heard(id) ? ' talk' : v?.on && id === this.m.me ? ' open' : ''; }
  /** 隊友名單；回傳最近的倒地隊友在哪裡 */
  crew() {
    const { m, g } = this, ids = new Set(); for (const q of m.dir.mates) { ids.add(q.id); const f = q.flags, v = m.net.mate?.badge(q.id) ?? ''; this.row(q.id, q.name, f & F.OUT ? '陣亡' : f & F.DOWN ? '倒地' : f & F.AWAY ? '暫離' : v, q.dead ? 0 : q.hp, (f & (F.DOWN | F.OUT) ? 'off' : '') + (v ? ' vm' : '') + this.talk(q.id)); } if (m.net.voice?.on && !COARSE) { ids.add(m.me); this.row(m.me, '你', '', null, 'me' + this.talk(m.me)); } this.only(ids);   // 手機的麥克風按鈕自己會亮，電腦要在名單上看
    return this.nearest(m.dir.mates.filter(q => q.dead && !(q.flags & F.OUT)));
  }
  nearest(L) { const p = this.g.player.pos; return L.sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0]; }
  /** 目標照任務腳本；隊友倒地時先指向他 */
  team() { const { m, g } = this, hurt = this.crew(); g.goal = g.player.dead ? null : hurt ? hurt.lies(this.gp ??= new THREE.Vector3()) : m.mark; }
  coop() {
    const { m, g } = this, w = m.wave, hurt = this.crew(); if (w) this.goal(w.st === 'rest' ? `下一波 ${Math.ceil(left(w.end))} 秒` : `第 ${w.n}／${w.of} 波　剩 ${w.left}`); const p = g.player, last = !hurt && w?.st === 'wave' && w.left <= 2 ? this.nearest(m.dir.list.filter(f => !f.dead)) : null, at = hurt ? hurt.lies(this.gp ??= new THREE.Vector3()) : last ? (this.gp ??= new THREE.Vector3()).set(last.pos.x, last.pos.y + 1.2, last.pos.z) : null; g.goal = p.dead ? null : at;
    if (m.boss) { const f = m.dir.byNid.get(m.boss.id); if (f) { m.boss.on = true; g.hud.boss('重裝隊長', f.hp / m.boss.hp); } else if (m.boss.on) { m.boss = null; g.hud.boss(null); } }
  }
  duel() {
    const { m } = this, b = m.board; if (!b) return; const wait = left(b.go); if (b.pts) this.sides(b); else this.ranks(b); this.goal(wait > 0 ? `${Math.ceil(wait)} 秒後開始` : `先拿 ${b.of} 分　${clock(left(b.end))}`);
  }
  /** 分兩隊：自己那隊在上面，隊友有血條 */
  sides(b) {
    const { m } = this, ids = new Set(), my = m.side(m.me); let i = 0, j = 0; const put = (k, s, ...a) => { ids.add(k); const r = this.row(k, ...a), at = `${++j} / ${s === my ? 1 : 2}`; if (r.at !== at + i) { r.at = at + i; r.style.order = i; r.style.gridArea = at; } i++; };   // 手機是兩欄的格子：一隊一欄
    for (const s of [my, 1 - my]) { j = 0; put('s' + s, s, SIDES[s], String(b.pts[s]), null, 'sd', CSS[s]); for (const [id, k] of b.s) if (m.side(id) === s) { const q = m.ally(id) && m.dir.byId.get(id); put(id, s, id === m.me ? '你' : m.name(id), String(k), q ? q.dead ? 0 : q.hp : null, (id === m.me ? 'me' : q?.dead ? 'off' : '') + this.talk(id)); } } this.only(ids);
  }
  /** 各自為戰：照分數排 */
  ranks(b) {
    const { m } = this, L = [...b.s].sort((x, y) => y[1] - x[1] || x[2] - y[2]), ids = new Set(); L.forEach(([id, k], i) => { ids.add(id); const r = this.row(id, id === m.me ? '你' : m.name(id), String(k), null, (id === m.me ? 'me' : '') + this.talk(id)); if (r.style.order !== String(i)) r.style.order = i; }); this.only(ids);
  }
}
