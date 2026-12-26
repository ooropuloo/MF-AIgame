// 房間等人的規則：倒數、補時間、再等一下、斷線保留座位、房主代理、沒人在的房間讓出來。
// 直接跑 server/hall.mjs，不開連線；時間縮成一百分之一（5 分鐘→3 秒）。node tools/test/hall.mjs
process.env.COLD_WAIT = 3000; process.env.COLD_ROOMS = 2; const { MAX, connect, count, fresh, setup } = await import('../../server/hall.mjs'); const { PROTO } = await import('../../src/net/proto.js');
let bad = 0; const ok = (c, t) => { console.log(`${c ? '通過' : '失敗'}　${t}`); if (!c) bad++; }, wait = ms => new Promise(r => setTimeout(r, ms)), logs = []; setup({ log: t => logs.push(t) });
/** 假的連線：介面照 ws 套件，送出去的都記在 ev */
class Ws { constructor() { this.f = {}; this.readyState = 1; this.bufferedAmount = 0; this.ev = []; } on(k, f) { this.f[k] = f; } send(d) { if (this.readyState === 1 && typeof d === 'string') this.ev.push(JSON.parse(d)); } ping() { if (this.live) this.f.pong?.(); } end(c) { if (this.readyState === 3) return; this.readyState = 3; this.f.close?.(c); } close(c) { this.end(c); } terminate() { this.end(1006); } }
class P {
  constructor(name) { this.name = name; } get ev() { return this.w.ev; } got(t) { return this.ev.findLast(m => m.t === t); } get room() { return this.got('room'); } get hall() { return this.ev.findLast(m => m.t === 'hi' || m.t === 'n'); } say(o) { this.w.f.message(JSON.stringify(o), false); }
  on(seat) { this.w = new Ws(); this.w.live = true; connect(this.w, this.name); this.say({ t: 'hi', v: PROTO, name: this.name, ...seat }); return this; } make(mode = 'coop', pub = true) { this.say({ t: 'make', mode, pub }); return this; } join(p) { this.say({ t: 'join', code: p.room.code }); return this; } get seat() { const m = this.got('in'); return { code: m.code, key: m.key }; } off(c) { this.last = this.seat; this.w.end(c); } back() { return this.on(this.last); }
}
const left = p => p.room.left / MAX.wait, near = (a, b, d = .03) => Math.abs(a - b) < d, sec = x => (x * 300).toFixed(0) + ' 秒', who = p => p.room.list.map(q => q.name + (q.on ? '' : '（暫離）')).join('、');
/** 每一段從空的大廳開始 */
const part = async (t, f) => { fresh(); logs.length = 0; const T = performance.now(); console.log('── ' + t); try { await f(); } catch (e) { ok(false, '中斷 ' + e.stack.split('\n').slice(0, 2).join(' ')); } };

// 各段互不相干，但共用同一份房間清單，所以一段一段跑
await part('一個人等', async () => { const a = new P('甲').on().make(); ok(near(left(a), 1), `開房：還有 ${sec(left(a))}`); await wait(MAX.wait - 300); ok(a.room && !a.got('no'), '時間到之前房間還在'); await wait(500); ok(a.got('no')?.why === 'alone' && count().rooms === 0, '時間到：關房，說明是沒有人進來'); ok(a.hall?.open === 0, '人回到大廳，列表更新'); a.make(); ok(count().rooms === 1 && near(left(a), 1), '同一條連線可以馬上再開一間'); });
await part('有人進來', async () => {
  const a = new P('甲').on().make(), b = new P('乙').on(), c = new P('丙').on(); await wait(MAX.wait * .1); b.join(a); ok(near(left(a), .9), `剩很多時有人進來：不會變短（${sec(left(a))}）`); await wait(MAX.wait * .7); c.join(a); ok(near(left(a), .6), `剩一分鐘時有人進來：補到 ${sec(left(a))}`); c.say({ t: 'out' }); ok(near(left(a), .6, .05) && who(a) === '甲、乙', '有人離開：不動'); a.say({ t: 'set', mode: 'duel' }); ok(near(left(a), .6, .05), '改玩法：不動');
  await wait(MAX.wait * .3); b.say({ t: 'stay' }); ok(near(left(a), 1), `不是房主也能按「再等一下」：回到 ${sec(left(a))}`); await wait(MAX.wait - 200); ok(!a.got('no'), '時間到之前房間還在'); await wait(400); ok(a.got('no')?.why === 'idle' && b.got('no')?.why === 'idle' && count().rooms === 0, '一直沒開始：關房，兩個人都收到說明'); });
await part('切去別的 App 傳邀請', async () => {
  const a = new P('甲').on().make(), b = new P('乙').on(); a.off(1006); await wait(MAX.away * 1.5); ok(count().rooms === 1 && b.hall.list[0]?.by === '甲', `房主斷線超過 ${sec(MAX.away * 1.5 / MAX.wait)}，沒有別人在：房間留著，大廳還看得到`); b.join({ room: { code: a.last.code } }); ok(who(b) === '甲（暫離）、乙' && b.room.host === b.room.you, `朋友先到：${who(b)}，由朋友代理房主`); a.back(); ok(who(b) === '甲、乙' && b.room.host === a.room.you && a.room.you === 1, '房主回來：同一個位子，房主還給他');
  a.off(1006); await wait(MAX.away * .8); ok(who(b) === '甲（暫離）、乙', '有別人在時，先留 90 秒'); await wait(MAX.away * .4); ok(who(b) === '乙' && b.room.host === b.room.you, '超過 90 秒才收回座位，換人當房主'); a.back(); ok(a.got('hi')?.lost === true, '太晚回來：會知道座位沒了'); });
await part('關掉分頁、重新整理', async () => { const a = new P('甲').on().make(); a.off(1001); await wait(MAX.shut * .5); a.back(); ok(who(a) === '甲', '重新整理：接回原本的房間'); a.off(1001); await wait(MAX.shut + 120); ok(count().rooms === 0, `關掉分頁：${sec(MAX.shut / MAX.wait)}後就收房，不佔位子`); });
await part('滿了', async () => {
  const a = new P('甲').on().make(), b = new P('乙').on().make(), c = new P('丙').on(); c.make(); ok(c.got('no')?.why === 'busy' && c.got('no').max === 2, '兩間都有人：第三間開不了'); a.off(1006); await wait(MAX.spare * .5); const n = c.ev.length; c.make(); ok(c.ev.slice(n).some(m => m.why === 'busy'), '房主剛離開半分鐘：還不讓出來'); ok(c.ev.findLast(m => m.t === 'n' || m.t === 'hi').open === 2, '大廳還是顯示兩間都滿'); await wait(MAX.spare * .6 + 160); ok(c.ev.findLast(m => m.t === 'n').open === 1, '離開一分鐘以上：大廳改成還能開一間'); c.make(); ok(c.room?.list.length === 1 && count().rooms === 2, '離開一分鐘以上：讓給要開房的人'); ok(!b.got('no'), '有人在的那間不受影響'); });
await part('開始之後', async () => {
  const a = new P('甲').on().make('duel'), b = new P('乙').on().join(a); b.off(1006); a.say({ t: 'go' }); ok(a.room.phase === 'lobby', '對戰只剩一個人連著，不能開始'); b.back(); await wait(MAX.wait * .8); for (const p of [a, b]) p.w.send = d => { if (typeof d === 'string') { const m = JSON.parse(d); p.ev.push(m); if (m.t === 'load') queueMicrotask(() => p.say({ t: 'ok' })); } }; a.say({ t: 'go' }); await wait(MAX.wait * .5); ok(a.room.phase === 'play' && !a.got('no'), '倒數快到時開始：進場後不再倒數');
  a.say({ t: 'stay' }); const s = ['s', 0, 0, 0, 0, 0, 0, 0, 0, 100]; for (let i = 0; i < 6; i++) { a.say(s); b.say(s); await wait(50); } ok(a.room.phase === 'play', '比賽中送「再等一下」沒有作用'); });
fresh(); ok(!logs.some(t => /出錯|失敗/.test(t)), '伺服器沒有出錯'); console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
