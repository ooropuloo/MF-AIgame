// 多人連線的大廳：名字、開房間、房號、名單、開始、結算。比賽本身在 match.js。
import { h } from '../ui/hud.js'; import { icon } from '../ui/icons.js';
import { ARENAS, LEVELS } from '../game/levels/index.js';
import { Link } from './link.js';
import { Match } from './match.js'; import { Team } from './team.js';
import { Voice } from './voice.js'; import { Mate } from './mate.js';
import { MODES, TEAM, HOLD, DUELS, ROOM, NEED, CSS, CALL, DUEL, SNIPE, SEATS, SIDES } from './proto.js';
const WHY = { version: '遊戲更新過了，請重新整理頁面。', alone: '一直沒有人進來，房間已經關閉。', idle: '一直沒有開始，房間已經關閉。', none: '沒有這個房號。', full: '這個房間滿了。', lost: __CLOUD__ ? '連不上房間。如果一直連不上，可能是今天的免費額度用完了，早上八點恢復。單人可以照常玩。' : '連不上伺服器。', elsewhere: '這個座位在另一個視窗連上了。', seat: '離開太久，座位已經收回。' };
const FEW = n => '零一兩三四五六七八九十'[n] ?? n, busy = n => `最多開${FEW(n)}間房，現在都開滿了。可以加入公開的房間，或跟朋友要房號。`;
const DIFF = { easy: '新兵', normal: '老兵', hard: '冷光' };
const map = id => ARENAS[id] || LEVELS.find(l => l.id === id), chap = id => { const l = map(id); return `<i>${l.chapter}</i>${l.title}`; };
const RULE = { team: '最多四人一起打單人的章節，人不夠可以加電腦。倒地靠過去就能救，全倒回檢查點。房主離開就結束。', coop: r => `一到四人守住${map(r.map).title}，共八波。隊友倒地，靠過去就能救。人不夠可以加電腦隊友，坐滿時朋友進來，電腦會讓位。`, duel: r => { const s = map(r.pit).rule === 'snipe', K = s ? SNIPE : DUEL; return `${r.teams ? '分兩隊打' : '二到四人各自為戰'}${s ? '，只有狙擊槍和近戰：爆頭一槍、身體兩槍' : ''}${s ? '。' : '，'}先拿 ${r.teams ? `${K.team} 分的隊伍` : `${K.score} 分的人`}贏，時間六分鐘。${r.teams ? '打不到隊友，麥克風只有隊友聽得到。按隊名換隊。' : '人不夠可以加電腦對手。'}`; } };
const seg = (k, O) => `<div class="seg" data-k="${k}">${O.map(([v, t]) => `<button data-a="n:${k}" data-v="${v}">${t}</button>`).join('')}</div>`, clock = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;

export class Net {
  constructor(g) {
    this.g = g; if (__SOLO__) { g.touch.b.mic.style.display = 'none'; return; }   // 單人版：不建大廳、不連線；「按鈕位置」頁也不要出現麥克風鈕
    this.me = 0; this.room = null; this.match = null; this.code = ''; this.todo = null; this.https = ''; this.voice = new Voice(this);
    this.link = new Link({ down: () => this.note('連線斷了，正在重新連線。'), fail: why => this.fail(why), message: m => this.take(m), voice: b => this.voice.hear(b) }); const H = g.hud;
    this.p1 = H.page('net', `<div class="scr pane" data-back="n:back"><div class="box nt"><h2>多人連線</h2><div class="nc"><section><label class="nl">名字<input type="text" maxlength="10" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="冷光"></label><div class="nl">開新房間<em></em><div class="nb">${Object.entries(MODES).map(([v, t]) => `<button data-a="n:make" data-v="${v}">${t}</button>`).join('')}</div></div><p class="nm"></p></section><section><div class="seg tb"><button data-a="n:tab" data-v="list">公開的房間</button><button data-a="n:tab" data-v="code">輸入房號</button></div><div class="pn"><div class="rl"></div><div class="kp"><div class="cd"><b></b><b></b><b></b><b></b></div><div class="ky">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="n:key" data-v="${n}">${n}</button>`).join('')}<button data-a="n:del" class="s">刪除</button><button data-a="n:key" data-v="0">0</button><button data-a="n:join" class="s">加入</button></div></div></div></section></div><div class="btns foot"><button data-a="n:back">返回</button></div></div></div>`);
    this.p2 = H.page('room', `<div class="scr pane" data-back="n:leave"><div class="box nt"><div class="rh"><p><small>房號</small><b></b></p><div class="nb"><button data-a="n:share">複製邀請連結</button><button data-a="n:mic">開麥克風</button><button data-a="n:mateSet">語音隊友：關</button></div></div><div class="nc"><section><div class="ps"></div><p class="ru"></p></section><section><div class="row"><span>玩法</span>${seg('mode', Object.entries(MODES))}</div><div class="row cs"><span>章節</span><div class="dd"><button data-a="n:drop" aria-haspopup="true"></button>${seg('ch', TEAM.map(id => [id, chap(id)]))}</div></div><div class="row ms"><span>地圖</span>${seg('map', HOLD.map(id => [id, map(id).title]))}</div><div class="row ps2"><span>地圖</span>${seg('pit', DUELS.map(id => [id, map(id).title]))}</div><div class="row td"><span>隊伍</span>${seg('teams', [['0', '各自為戰'], ['1', '分兩隊']])}</div><div class="row bt"><span>電腦</span>${seg('bots', [['0', '不加'], ['1', '1 位'], ['2', '2 位'], ['3', '3 位']])}</div><div class="row df"><span>難度</span>${seg('diff', Object.entries(DIFF))}</div><div class="row"><span>房間</span>${seg('pub', [['1', '公開'], ['0', '不公開']])}</div><p class="nm"></p></section></div><div class="btns foot rf"><button data-a="n:go" data-first>開始</button><button data-a="n:leave">離開房間</button><div class="cw"><span></span><b></b><em>後關閉房間</em><button data-a="n:stay">再等一下</button></div></div></div></div>`);
    this.p3 = H.page('score', `<div class="scr pane" data-back="n:room"><div class="box nt"><h2></h2><p class="ru"></p><table><thead><tr></tr></thead><tbody></tbody></table><div class="btns foot rf"><button data-a="n:room">回到房間</button><button data-a="n:leave">離開</button><div class="cw q"><span></span><b></b><em>後關閉房間</em><button data-a="n:stay">再等一下</button></div></div></div></div>`);
    this.mate = new Mate(this); const I = this.input = this.p1.querySelector('input'); I.value = g.settings.name || ''; I.onchange = () => { g.settings.name = I.value = I.value.trim(); g.applySettings(); }; I.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') I.blur(); }; I.onblur = () => scrollTo(0, 0);   // iPhone 收鍵盤後畫面會停在被推上去的位置
    addEventListener('keydown', e => { if (g.hud.on !== 'net' || e.target === I) return; if (/^\d$/.test(e.key)) { this.tab('code'); this.action('key', e.key); } else if (e.key === 'Backspace') this.action('del'); });
    this.p2.addEventListener('pointerdown', e => { if (!e.target.closest('.dd')) this.drop0(false); }); this.drop0(false); this.tab('list'); this.seats = []; this.due = 0; setInterval(() => this.beat(), 150);
  }
  /** 章節的下拉清單。開著的時候，返回鍵先收清單，不會離開房間 */
  drop0(on) { const p = this.p2, L = p.querySelector('.dd .seg'); if (L.hidden === !on) return; L.hidden = !on; p.dataset.back = on ? 'n:drop' : 'n:leave'; p.querySelector('.dd').classList.toggle('on', on); if (on) L.querySelector('.on')?.focus({ preventScroll: true }); else if (L.contains(document.activeElement)) p.querySelector('.dd > button').focus({ preventScroll: true }); }
  get host() { return this.room?.host === this.me; }
  /** 房主只能選自己單人模式已經開放的章節；彩蛋小地圖隨時可以選 */
  may(id) { return !!map(id).bonus || LEVELS.findIndex(l => l.id === id) <= this.g.save.unlocked; }
  get modeName() { return MODES[this.room?.mode] || '多人連線'; }
  /** 開機後：上次的座位還留著就接回去；網址帶房號就直接加入 */
  wake() { if (__SOLO__) return; const c = new URLSearchParams(location.search).get('room'); if (this.link.seat) this.open('回到剛才的房間。'); else if (/^\d{4}$/.test(c || '')) { this.open(); this.code = c; this.dots(); this.join(); } }
  open(t = '') { if (__SOLO__) return; this.g.hud.show('net'); this.note(t); this.code = ''; this.dots(); this.link.connect(this.name()); }
  name() { return this.input.value.trim() || '冷光'; }
  note(t, href) { for (const p of [this.p1, this.p2]) { const e = p.querySelector('.nm'); e.textContent = t; if (href) { const a = document.createElement('a'); a.href = href; a.textContent = '改用 https 網址開啟'; e.append(a); } } }
  /** 還能開幾間房（伺服器有上限） */
  left(m) { this.p1.querySelector('.nl em').textContent = !m.max ? '' : m.open < m.max ? `還能開${FEW(m.max - m.open)}間` : `已開滿${FEW(m.max)}間`; this.rooms(m.list || [], m.open || 0); }
  /** 公開的房間：點一下就加入 */
  rooms(L, all) {
    const R = this.p1.querySelector('.rl'), at = R.contains(document.activeElement) && document.activeElement.dataset.v, hid = all - L.length, line = t => Object.assign(document.createElement('p'), { textContent: t });
    R.replaceChildren(...L.map(r => { const e = h('<button data-a="n:pick"><b></b><em></em><span></span></button>'), full = r.n >= r.of; e.dataset.v = r.code; e.disabled = full; e.children[0].textContent = `${r.by}的房間`; e.children[1].textContent = `${r.n}／${r.of}`; e.children[2].textContent = `${MODES[r.mode]}${r.mode === 'team' ? `　${map(r.ch).chapter}` : r.mode === 'coop' ? `　${map(r.map).title}` : r.pit ? `　${map(r.pit).title}${r.teams ? '　分兩隊' : ''}` : ''}${r.mode === 'duel' ? '' : `　${DIFF[r.diff]}`}　${full ? '滿了' : r.play ? '進行中，可以中途加入' : '等人加入'}`; return e; }), ...(L.length ? [] : [line('現在沒有公開的房間。自己開一間，或輸入朋友給的房號。')]), ...(hid > 0 ? [line(`另外有${FEW(hid)}間不公開，要輸入房號才能進。`)] : []));
    if (at) [...R.children].find(e => e.dataset.v === at)?.focus();
  }
  tab(v) { const p = this.p1; for (const b of p.querySelectorAll('.tb button')) b.classList.toggle('on', b.dataset.v === v); p.querySelector('.rl').hidden = v !== 'list'; p.querySelector('.kp').hidden = v !== 'code'; }
  /** 給朋友的連結：自己已經在 https 就用現在的網址，不然用對外網址 */
  link2() { const u = new URL(location.pathname, location.protocol === 'https:' ? location.origin : this.https || location.origin); if (this.room) u.searchParams.set('room', this.room.code); return u; }
  dots() { const b = this.p1.querySelectorAll('.cd b'); b.forEach((e, i) => { e.textContent = this.code[i] || ''; e.classList.toggle('at', i === this.code.length); }); }
  /** 還沒連上就先記著，連上再送 */
  ask(o) { this.input.onchange(); this.note(this.link.open ? '' : '正在連線。'); this.todo = o; if (this.link.open) { this.link.name = this.name(); this.link.hello(); } else this.link.connect(this.name()); }
  join() { if (this.code.length === 4) this.ask({ t: 'join', code: this.code }); else this.note('房號是四個數字。'); }
  action(a, v) {
    if (__SOLO__) return; const L = this.link; if (a.startsWith('mate')) this.mate.action(a, v); else if (a === 'drop') this.drop0(this.p2.querySelector('.dd .seg').hidden); else if (a === 'open') this.open(); else if (a === 'back') { L.quit(); this.g.hud.show('menu'); } else if (a === 'make') this.ask({ t: 'make', mode: v, ch: TEAM.findLast(id => !map(id).bonus && this.may(id)), pub: this.g.settings.pub !== false }); else if (a === 'tab') this.tab(v); else if (a === 'pick') this.ask({ t: 'join', code: v }); else if (a === 'key') { if (this.code.length < 4) { this.code += v; this.dots(); if (this.code.length === 4) this.join(); } } else if (a === 'del') { this.code = this.code.slice(0, -1); this.dots(); } else if (a === 'join') this.join();
    else if (a === 'mode' || a === 'diff' || a === 'ch' || a === 'map' || a === 'pit' || a === 'bots') { if (a === 'ch') { this.p2.querySelector('.dd > button').focus({ preventScroll: true }); this.drop0(false); } if (this.host) L.raw({ t: 'set', [a]: v }); } else if (a === 'pub') { if (this.host) { this.g.settings.pub = v === '1'; this.g.applySettings(); L.raw({ t: 'set', pub: v === '1' }); } } else if (a === 'teams') { if (this.host) L.raw({ t: 'set', teams: v === '1' }); } else if (a === 'side') L.raw({ t: 'side', id: +v }); else if (a === 'go') L.raw({ t: 'go' }); else if (a === 'stay') L.raw({ t: 'stay' }); else if (a === 'share') this.share(); else if (a === 'mic') this.voice.toggle(); else if (a === 'leave') this.leave(); else if (a === 'room') this.lobby();
  }
  async share() {
    const u = this.link2(); if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: '冷光', text: `房號 ${this.room.code}`, url: u.href }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    let ok = false; try { await navigator.clipboard.writeText(u.href); ok = true; } catch { const t = document.createElement('textarea'); t.value = u.href; t.style.cssText = 'position:fixed;opacity:0;user-select:text;-webkit-user-select:text'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { /* 下面會直接顯示網址 */ } t.remove(); } this.note(ok ? '邀請連結複製好了。' : u.href);
  }
  // ------------------------------------------------------------ 伺服器訊息
  take(m) {
    if (Array.isArray(m)) { if (m[0] === 'w') this.match?.dir.snap(m[1], m[2], m[3]); return; } const M = this.match;
    switch (m.t) {
      case 'hi': this.https = m.https || ''; this.left(m); if (m.lost && (this.room || M)) { this.drop('seat'); return; } if (this.todo) { this.link.raw(this.todo); this.todo = null; } else if (!this.room) this.note(''); break;
      case 'n': this.left(m); break;
      case 'no': if (m.why === 'alone' || m.why === 'idle') { this.fail(m.why); break; } this.note(m.why === 'busy' ? busy(m.max) : WHY[m.why] || '伺服器沒有接受。'); this.code = ''; this.dots(); if (m.why === 'version') this.link.quit(); break;
      case 'in': this.me = m.you; this.code = m.code; this.note(''); break;
      case 'room': { const was = this.room; this.room = m; this.me = m.you; this.due = Date.now() + m.left; this.draw(); if (!was) this.note(''); if (m.phase === 'lobby' && !M && !this.loading && this.g.hud.on !== 'score' && this.g.hud.on !== 'mate' && this.g.hud.on !== 'room' && this.g.state !== 'load') this.lobby(); break; }
      case 'load': this.load(map(m.arena)); break;
      case 'go': this.loading = false; if (M?.lead && M.live && m.lead === this.me) { M.resume(m); break; } this.close(); this.match = this.g.match = new (m.mode === 'team' ? Team : Match)(this.g, this, m); this.match.start(); break;
      case 'x': M?.q.push(m); break;
      case 'e': M?.on(m.e); break;
      case 'end': this.end(m); break;
    }
  }
  async load(def) {
    if (this.match && this.g.def === def) return this.link.raw({ t: 'ok', live: this.match.live }); if (this.loading) return; this.loading = true; clearTimeout(this.et);   // 斷線接回來，地圖還在就直接進場
    await this.g.bring(def); this.loading = false; if (this.g.gone) return; if (this.room && this.room.phase !== 'lobby') this.link.raw({ t: 'ok' }); else { this.g.menu(); if (this.room) this.lobby(); else this.g.hud.show('net'); }
  }
  lobby() { this.draw(); this.g.hud.show(this.room ? 'room' : 'net'); }
  draw() {
    const r = this.room; if (!r) return; const p = this.p2, $ = s => p.querySelector(s), me = this.host, split = r.mode === 'duel' && r.teams, few = r.list.filter(q => q.on).length < NEED[r.mode], lone = split && new Set(r.list.filter(q => q.on).map(q => q.side)).size < 2, need = few || lone, sel = $('.ps').contains(document.activeElement) && document.activeElement.dataset.v, men = r.list.filter(q => !q.bot).length, full = men; let open = ROOM[r.mode] - men; $('.rh b').textContent = r.code; this.seats = Array.from({ length: SEATS }, (_, i) => { const q = r.list.find(q => q.id === i + 1), e = h(`<p><i></i><b></b><span class="mi">${icon('mic')}</span><em></em></p>`); e.style.setProperty('--c', split ? q ? CSS[q.side] : 'var(--dim)' : CSS[i]); e.no = i + 1; if (!q && open-- <= 0) return null; e.className = q ? '' : 'no'; e.children[1].textContent = q ? q.name : '空位'; e.children[3].textContent = q ? q.bot ? '電腦' : !q.on ? '暫離' : q.id === this.me ? '你' : q.id === r.host ? '房主' : CALL[i] : ''; if (split && q) { const b = h('<button data-a="n:side"></button>'); b.dataset.v = q.id; b.textContent = SIDES[q.side]; b.disabled = !me && q.id !== this.me; e.append(b); } return e; }).filter(Boolean); $('.ps').classList.toggle('sd', split); $('.nc').classList.toggle('six', r.mode === 'duel' && r.list.some(q => q.bot)); $('.ps').replaceChildren(...this.seats); if (sel) $(`.ps [data-v="${sel}"]`)?.focus({ preventScroll: true });
    for (const b of p.querySelectorAll('.seg button')) { const k = b.parentNode.dataset.k; b.classList.toggle('on', b.dataset.v === (k === 'pub' || k === 'teams' ? String(+!!r[k]) : k === 'bots' ? String(Math.min(r.bots ?? 0, SEATS - men)) : String(r[k] ?? 0))); b.disabled = !me || (k === 'mode' && full > ROOM[b.dataset.v]) || (k === 'ch' && !this.may(b.dataset.v)) || (k === 'bots' && +b.dataset.v > SEATS - men); } $('.df').hidden = r.mode === 'duel' && !r.list.some(q => q.bot); $('.cs').hidden = r.mode !== 'team'; $('.dd > button').innerHTML = chap(r.ch); $('.dd > button').disabled = !me; if (!me || r.mode !== 'team') this.drop0(false); $('.ms').hidden = r.mode !== 'coop'; $('.ps2').hidden = $('.td').hidden = r.mode !== 'duel'; const ru = RULE[r.mode]; $('.ru').textContent = (typeof ru === 'function' ? ru(r) : ru) + (r.pub ? '' : '不公開：要有房號或邀請連結。'); const go = $('[data-a="n:go"]'); go.disabled = !me || need; go.textContent = few ? '等玩家加入，或加電腦' : lone ? '兩隊都要有人' : me ? '開始' : '等房主開始'; $('[data-a="n:mateSet"]').hidden = r.mode !== 'team' || !me; this.voice.paint(); this.mate.paint(); this.beat();
  }
  /** 在房間等人時：誰在講話，還有多久房間會關。最後一分鐘變明顯，可以按「再等一下」 */
  beat() {
    const r = this.room; if (r?.phase !== 'lobby') return; this.seats.forEach(e => e.classList.toggle('talk', this.voice.heard(e.no))); const s = Math.max(0, Math.ceil((this.due - Date.now()) / 1000));
    for (const p of [this.p2, this.p3]) { const e = p.querySelector('.cw'); e.classList.toggle('hot', s <= 60); e.classList.toggle('last', s <= 10); e.children[0].textContent = r.list.filter(q => !q.bot).length > 1 ? '等待開始' : '等人加入'; e.children[1].textContent = clock(s); }
  }
  // ------------------------------------------------------------ 結束與離開
  end(m) {
    const M = this.match, g = this.g; if (!M) return; const top = Math.max(...m.s.map(q => q.k)), my = m.s.find(q => q.id === this.me)?.side ?? 0, pts = m.pts, tie = pts && pts[0] === pts[1], won = pts ? pts[my] > pts[1 - my] : m.s.find(q => q.id === this.me)?.k === top && top > 0, coop = m.mode === 'coop', team = m.mode === 'team', t = m.fail ? '伺服器出錯了' : m.idle ? '房間閒置太久' : team ? m.win ? '任務完成' : '房主離開，任務結束' : coop ? m.win ? '守住了' : '失守' : tie ? '平手' : pts ? `${SIDES[+(pts[1] > pts[0])]}獲勝` : won ? '你贏了' : '比賽結束'; M.live = false; g.input.on = false; g.input.clear(); g.touch.show(false); g.over = false; g.hud.show(null); M.hud.banner(t, coop && !m.win ? `撐到第 ${m.wave} 波` : ''); g.audio.play(m.win || won ? 'st_win' : 'st_dead'); g.fadeTo = .35;
    if (team && m.win) g.unlock(g.index); const H = team || coop ? ['', '擊殺', '爆頭', '倒地', '救援'] : ['', '得分', '爆頭', '陣亡'], S = [...m.s].sort((a, b) => (pts ? pts[b.side] - pts[a.side] || a.side - b.side : 0) || b.k - a.k || a.d - b.d), p = this.p3, cell = (t, x) => { const e = document.createElement(t); e.textContent = x; return e; }; p.querySelector('h2').textContent = t; p.querySelector('.ru').textContent = `${MODES[m.mode]}　${team ? `${g.def.chapter}　` : coop ? `${g.def.title}　第 ${m.wave}／${m.of} 波　` : pts ? `${SIDES[0]} ${pts[0]}：${pts[1]} ${SIDES[1]}　` : ''}${clock(m.time)}`; p.querySelector('thead tr').replaceChildren(...H.map(x => cell('th', x))); p.querySelector('tbody').replaceChildren(...S.map(q => { const r = document.createElement('tr'); r.style.setProperty('--c', CSS[pts ? q.side : q.id - 1]); if (q.id === this.me) r.className = 'me'; r.append(cell('td', q.name), ...(team || coop ? [q.k, q.h, q.d, q.r] : [q.k, q.h, q.d]).map(x => cell('td', x))); return r; }));
    clearTimeout(this.et); this.et = setTimeout(() => { if (this.match !== M) return; g.menu(); g.hud.show('score'); }, 2600);
  }
  /** 收掉比賽，不離開房間 */
  close() { clearTimeout(this.et); if (this.match) { const m = this.match; this.match = this.g.match = null; m.close(); } }
  leave() { this.voice.off(); this.link.quit(); this.room = null; this.me = 0; this.g.menu(); this.g.hud.show('menu'); }
  /** 被迫離開：座位沒了或伺服器連不上 */
  drop(why) { this.room = null; this.me = 0; this.todo = null; if (this.g.state !== 'menu') this.g.menu(); this.g.hud.show('net'); this.note(WHY[why]); }
  fail(why) { this.link.seat = null; this.voice.off(); this.drop(why); }
}
