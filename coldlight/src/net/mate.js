// 語音隊友：玩家開麥克風直接跟電腦隊友講話，雲端的即時語音模型聽、回話，並用工具下令給電腦隊友（aide.js → bot.js）。
// 金鑰是玩家自己的，只存在這台裝置的瀏覽器，直接連到 Google 或 xAI，不經過遊戲的伺服器，也不寫進錯誤回報。
// 沒額度、金鑰不能用、連不上：電腦隊友照原本的樣子玩，畫面上標出原因。
import { seal, unseal } from './vault.js';
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), KEY = 'cold.mate';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const b64 = x => { const o = new Uint8Array(x.length * 2), v = new DataView(o.buffer); for (let i = 0; i < x.length; i++) v.setInt16(i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true); return btoa(String.fromCharCode(...o)); };
const pcm = s => { const t = atob(s), x = new Float32Array(t.length >> 1); for (let i = 0; i < x.length; i++) x[i] = ((t.charCodeAt(i * 2) | t.charCodeAt(i * 2 + 1) << 8) << 16 >> 16) / 32768; return x; };
/** 太平洋時間的下一個午夜：Gemini 的免費額度在這時候重置 */
export function reset(now = Date.now()) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(now).map(q => [q.type, +q.value])); return now + (86400 - p.hour * 3600 - p.minute * 60 - p.second) * 1000; }
const at = t => { const d = new Date(t), a = new Date(); return `${d.toDateString() === a.toDateString() ? '今天' : '明天'} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** 斷線或拒絕的原因歸成幾種。額度要先看：額度用完的訊息裡也會提到金鑰和帳單 */
export const why = (code, t = '') => /per.?minute/i.test(t) ? 'busy' : /prepa(id|y)|deplet|balance/i.test(t) ? 'paid' : /quota|exhaust|credit|billing|spending|rate.?limit|too many|\b(402|429)\b/i.test(t) || code === 402 || code === 429 ? 'out' : /api.?key|credential|unauth|permission|forbidden/i.test(t) || code === 401 || code === 403 ? 'key' : /not found|not supported|unsupported/i.test(t) ? 'model' : 'net';

const TOOLS = [
  { name: 'order', description: '操作你自己在遊戲裡的角色。玩家叫你做事，或你決定換做法時呼叫。', parameters: { type: 'object', properties: {
    action: { type: 'string', enum: ['follow', 'hold', 'go', 'attack', 'cease_fire', 'open_fire', 'reload', 'use', 'shoot', 'light_on', 'light_off'], description: 'follow 跟著玩家；hold 守在現在的位置；go 走到 place 然後守住；attack 主動去找敵人打；cease_fire 停火；open_fire 恢復開火；reload 換彈；use 去操作任務的東西（開關、總開關、門、電梯、電源、中繼器）；shoot 去打壞任務指定的東西（饋線箱、饋電箱、機關），不是打人；light_on、light_off 開關你自己的手電筒' },
    place: { type: 'string', enum: ['aim', 'goal', 'player', 'front', 'back', 'left', 'right'], description: '只有 go 要填。aim 玩家準星指的地方（「那邊」「那裡」）；goal 任務目標；player 玩家身邊；其他是玩家面對方向的前後左右' },
    meters: { type: 'number', description: 'front、back、left、right 要走幾公尺，沒說就用 6' }, who: { type: 'string', enum: ['me', 'second', 'third', 'others', 'all'], description: '誰去做。me 你自己（沒指名就是你）、second 電腦乙、third 電腦丙、others 你以外的電腦隊友、all 你和他們一起' } }, required: ['action'] } },
  { name: 'look', description: '看現在的戰況：你和玩家的血量、子彈、距離、看得到的敵人、任務目標。回答戰況之前一定要先看，不可以猜。', parameters: { type: 'object', properties: {} } },
];
const PROMPT = (name, map, crew) => `你是射擊遊戲《冷光》裡的隊友，名字叫${name}，正在和玩家用無線電通話，一起打「${map}」。說台灣的繁體中文口語，像可靠的老隊友。每次只說一句，最多二十個字，先做事再說話。玩家要你移動、守住、進攻、停火、換彈、跟上、按開關、打壞東西、開關手電筒，就呼叫 order，工具回 ok 才可以說收到；${crew.length ? `隊上還有${crew.join('、')}，他們聽不到玩家說話，只聽你的。玩家要他們做事，你就用 order 的 who 轉達，再回報一句。` : '隊上的電腦隊友只有你。'}問敵人、血量、子彈、目標，先呼叫 look 再照結果回答。工具說做不到時，照實說原因。不要編造看到的東西，不要唸出工具名稱或英文代號。（全形括號）裡的文字是遊戲通知你的事，不是玩家說的話，照它的意思說一句就好。`;

/** 兩家共用的樣子：open() 連線；hear(聲音) 送 16 kHz；tell(文字) 通知一件事；give(id, 名稱, 結果) 回工具。收到的事交給 on */
class Line {
  constructor(key, on, o) { this.key = key; this.on = on; this.o = o; this.dead = false; this.ready = false; }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  /** 網址裡有金鑰，出錯時的訊息不能往外丟 */
  dial(url, sub) {
    let w; try { w = this.ws = new WebSocket(url, sub); } catch { return this.fail('net', '網址不能用'); } w.binaryType = 'arraybuffer'; this.late = setTimeout(() => this.fail('net', '等太久'), 12000); w.onopen = () => this.hello();
    w.onmessage = e => { let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data)); } catch { return; } this.take(m); }; w.onclose = e => this.fail(why(e.code, e.reason), `${e.code} ${e.reason}`);
  }
  up() { if (this.ready || this.dead) return; clearTimeout(this.late); this.ready = true; this.on.ready(); }
  fail(kind, t) { if (this.dead) return; const was = this.ready; this.close(); this.on.fail(kind, String(t).replaceAll(this.key, '…').slice(0, 160), was); }
  close() { this.dead = true; this.ready = false; clearTimeout(this.late); if (this.ws) { this.ws.onclose = this.ws.onmessage = null; this.ws.onopen = () => this.ws.close(); if (this.ws.readyState === 1) this.ws.close(); } }
}

class Gemini extends Line {
  open() { this.dial('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(this.key)); }
  hello() {
    this.send({ setup: { model: 'models/' + this.o.model, generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } } }, systemInstruction: { parts: [{ text: this.o.prompt }] }, tools: [{ functionDeclarations: TOOLS.map(t => ({ ...t, behavior: 'BLOCKING' })) }], inputAudioTranscription: {}, outputAudioTranscription: {},
      realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 600 }, activityHandling: 'START_OF_ACTIVITY_INTERRUPTS' }, contextWindowCompression: { slidingWindow: {} }, sessionResumption: this.o.handle ? { handle: this.o.handle } : {} } });
  }
  hear(x) { this.send({ realtimeInput: { audio: { data: b64(x), mimeType: 'audio/pcm;rate=16000' } } }); }
  rest() { this.send({ realtimeInput: { audioStreamEnd: true } }); }
  tell(t) { this.send({ realtimeInput: { text: t } }); }
  give(id, name, r) { this.send({ toolResponse: { functionResponses: [{ id, name, response: { result: r } }] } }); }
  take(m) {
    if (m.setupComplete) this.up(); const s = m.serverContent; if (s) { if (s.inputTranscription?.text) this.on.said('you', s.inputTranscription.text); if (s.outputTranscription?.text) this.on.said('me', s.outputTranscription.text); if (s.interrupted) this.on.cut(); else for (const p of s.modelTurn?.parts ?? []) if (p.inlineData?.data) this.on.voice(pcm(p.inlineData.data), +/rate=(\d+)/.exec(p.inlineData.mimeType || '')?.[1] || 24000); if (s.turnComplete || s.interrupted) this.on.turn(); }
    for (const c of m.toolCall?.functionCalls ?? []) this.give(c.id, c.name, this.on.call(c.name, c.args || {})); const u = m.sessionResumptionUpdate; if (u?.resumable && u.newHandle) this.on.handle(u.newHandle); if (m.goAway) this.fail('move', '換一條連線'); if (m.error) this.fail(why(m.error.code, m.error.message), m.error.message);
  }
}

class Grok extends Line {
  /** 先用金鑰換一把短期的，再拿短期的連線：瀏覽器的 WebSocket 不能帶標頭 */
  async open() {
    this.late = setTimeout(() => this.fail('net', '等太久'), 12000); let r, t = ''; try { r = await fetch('https://api.x.ai/v1/realtime/client_secrets', { method: 'POST', headers: { Authorization: 'Bearer ' + this.key, 'Content-Type': 'application/json' }, body: '{"expires_after":{"seconds":300}}' }); t = await r.text(); } catch { return this.fail('net', '連不上 xAI'); }
    if (this.dead) return; clearTimeout(this.late); if (!r.ok) return this.fail(/incorrect api key/i.test(t) ? 'key' : why(r.status, t), `${r.status} ${t}`); let v; try { v = JSON.parse(t).value; } catch { /* 下面會處理 */ } if (!v) return this.fail('net', '沒有拿到短期金鑰'); this.dial('wss://api.x.ai/v1/realtime?model=' + this.o.model, ['xai-client-secret.' + v]);
  }
  hello() { const f = rate => ({ format: { type: 'audio/pcm', rate } }); this.calls = new Set(); this.owe = false; this.send({ type: 'session.update', session: { instructions: this.o.prompt, voice: 'eve', reasoning: { effort: 'none' }, turn_detection: { type: 'server_vad' }, audio: { input: { ...f(16000), transcription: { language_hint: 'zh' } }, output: f(24000) }, tools: TOOLS.map(t => ({ type: 'function', ...t })) } }); }
  hear(x) { this.send({ type: 'input_audio_buffer.append', audio: b64(x) }); }
  rest() { this.hear(new Float32Array(9600)); }
  tell(t) { this.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: t }] } }); this.send({ type: 'response.create' }); }
  /** 同一個呼叫會在兩種事件裡各出現一次，只做一次；整段回完才一起要下一句 */
  call(c) { if (!c.call_id || this.calls.has(c.call_id)) return; this.calls.add(c.call_id); let a = {}; try { a = JSON.parse(c.arguments || '{}'); } catch { /* 當成沒有參數 */ } this.owe = true; this.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(this.on.call(c.name, a)) } }); }
  take(m) {
    const t = m.type || ''; if (t === 'session.updated') this.up(); else if (t === 'response.created') this.id = m.response?.id; else if (t === 'response.output_audio.delta' || t === 'response.audio.delta') { if (!m.response_id || m.response_id !== this.stop) this.on.voice(pcm(m.delta || ''), 24000); }
    else if (t === 'input_audio_buffer.speech_started') { if (this.id) { this.stop = this.id; this.send({ type: 'response.cancel' }); } this.on.cut(); } else if (t === 'conversation.item.input_audio_transcription.completed') this.on.said('you', m.transcript || ''); else if (t === 'response.output_audio_transcript.done' || t === 'response.audio_transcript.done') this.on.said('me', m.transcript || '');
    else if (t === 'response.function_call_arguments.done') this.call(m); else if (t === 'response.done') { this.id = null; for (const c of m.response?.output ?? []) if (c.type === 'function_call') this.call(c); if (this.owe) { this.owe = false; this.send({ type: 'response.create' }); } else this.on.turn(); }
    else if (t === 'error') { const e = m.error || m, k = why(0, `${e.code || ''} ${e.message || ''}`); if (k === 'out' || k === 'key' || !this.ready) this.fail(k, e.message || ''); }   // 其他錯誤連線還能用
  }
}

/** 來源。models 依序試：各有各的免費額度，前一個用完換下一個。idle：麥克風關掉幾秒就斷線（Grok 按分鐘收費） */
const FROM = {
  gemini: { name: 'Gemini', Line: Gemini, models: ['gemini-live-1', 'gemini-4-live'], idle: 600, url: 'https://aistudio.google.com/api-keys', site: 'Google AI Studio', must: '金鑰的專案不能開 billing。', note: '在 AI Studio 的金鑰清單，Billing Tier 要寫 Free tier，才有每天重置的免費額度。開了 billing 就是付費層：先儲值再扣款，餘額歸零就停用。免費額度的對話，Google 會拿去改善產品。' },
  grok: { name: 'Grok', Line: Grok, models: ['grok-voice-latest'], idle: 45, must: '沒有免費額度，會扣錢。', url: 'https://console.x.ai/', site: 'xAI 主控台', note: '按通話分鐘扣你 xAI 帳號的餘額，每分鐘約 0.08 美元。關掉麥克風 45 秒後會自動斷線。' },
};
const SHORT = { link: '連線中', on: '語音', out: '沒額度', paid: '沒餘額', key: '金鑰錯', net: '連不上', busy: '稍等' };
const SIDE = d => { const a = ((d * 57.2958 % 360) + 540) % 360 - 180; return Math.abs(a) < 35 ? '前方' : Math.abs(a) > 145 ? '後方' : a > 0 ? (a < 80 ? '左前方' : '左邊') : a > -80 ? '右前方' : '右邊'; };
const KIND = { rifle: '步槍兵', rusher: '衝鋒兵', heavy: '重裝兵', sniper: '狙擊手' };

export class Mate {
  constructor(net) {
    this.net = net; this.st = 'idle'; this.line = null; this.mi = 0; this.tries = 0; this.rest = 0; this.off = 0; this.beat = 0; this.quiet = 0; const s = load(); this.s = { who: FROM[s.who] ? s.who : '', key: {}, box: s.box || {}, out: s.out || {}, once: !!s.once };
    const p = this.page = net.g.hud.page('mate', `<div class="scr pane" data-back="n:mateBack"><div class="box nt matep"><h2>語音隊友</h2><p class="ru">開麥克風，直接叫電腦甲跟上、守住、過去或進攻，他會回話。在「任務合作」加電腦就能用，由房主開。</p><div class="row"><span>來源</span><div class="seg" data-k="mateWho"><button data-a="n:mateWho" data-v="">不用</button>${Object.entries(FROM).map(([k, f]) => `<button data-a="n:mateWho" data-v="${k}">${f.name}</button>`).join('')}</div></div><div class="mateq"><label class="nl">你的金鑰<input type="password" maxlength="300" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label><div class="row"><span>記住</span><div class="seg" data-k="mateOnce"><button data-a="n:mateOnce" data-v="">記在這台</button><button data-a="n:mateOnce" data-v="1">只用這次</button></div></div><p class="ru no"></p></div><p class="nm"></p><div class="btns foot rf"><button data-a="n:mateBack">完成</button><button data-a="n:mateTry">測試金鑰</button><button data-a="n:mateDel">清除金鑰</button></div></div></div>`);
    const I = this.input = p.querySelector('input'); I.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') I.blur(); }; I.onchange = () => this.put(I.value); I.onblur = () => scrollTo(0, 0); setInterval(() => this.watch(), 250); this.wake(s.key || {});
  }
  get g() { return this.net.g; } get from() { return FROM[this.s.who]; } get key() { return this.s.key[this.s.who] || ''; }
  get voice() { return this.net.voice; }
  /** 額度用完到什麼時候；過了就是 0 */
  get dry() { const t = this.s.out[this.s.who] || 0; return t > Date.now() ? t : 0; }
  /** 不換金鑰就不會好的狀況：不要一直重連 */
  get stop() { return this.st === 'key' || this.st === 'paid' ? this.st : ''; }
  /** 有設定、是房主、場上有電腦隊友 */
  get use() { return !!(this.from && this.key && this.net.match?.lead && this.net.match.aides.size && this.net.match.live); }
  get aide() { const m = this.net.match; return m?.aides ? [...m.aides.values()][0] : null; }
  /** 開頁時把存著的金鑰解開。old：舊版留下的明碼，加密後換掉 */
  async wake(old) {
    const S = this.s; for (const w in old) S.key[w] = old[w]; if (Object.keys(old).length) { await Promise.all(Object.keys(old).map(w => this.keep(w))); this.save(); }
    for (const w of Object.keys(S.box)) { const x = S.box[w]; let t; try { t = await unseal(x); } catch { if (S.box[w] === x) delete S.box[w]; continue; } if (S.box[w] === x) S.key[w] ??= t; } this.paint();
  }
  /** 加密後存起來。加密不了（沒有 https、私密瀏覽）或選了「只用這次」就不存，只留在這一頁的記憶體 */
  async keep(w) { const v = this.s.key[w]; delete this.s.box[w]; if (!v || this.s.once) return; let x; try { x = await seal(v); } catch { return; } if (this.s.key[w] === v && !this.s.once) { this.s.box[w] = x; this.save(); } }
  save() { const { key, ...o } = this.s; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 私密瀏覽存不了，這一次還是能用 */ } }
  set(st) { if (this.st !== st) { this.st = st; this.paint(); } }
  // ------------------------------------------------------------ 設定頁
  action(a, v) {
    if (a === 'mateSet') { this.from0 = this.g.hud.on; this.g.hud.show('mate'); this.paint(); this.say(''); } else if (a === 'mateBack') { if (this.input.value !== this.key) this.put(this.input.value); this.probe?.close(); this.probe = null; if (this.net.room && this.from0 === 'room') this.net.lobby(); else this.g.hud.show(this.from0 || 'menu'); }
    else if (a === 'mateWho') { this.hang(); this.mi = 0; this.s.who = v; this.save(); this.say(''); this.set('idle'); this.paint(); } else if (a === 'mateOnce') { if (this.input.value !== this.key) this.put(this.input.value); this.s.once = !!v; if (v) this.s.box = {}; else for (const w in this.s.key) this.keep(w); this.save(); this.paint(); } else if (a === 'mateDel') { delete this.s.key[this.s.who]; delete this.s.box[this.s.who]; delete this.s.out[this.s.who]; this.save(); this.hang(); this.set('idle'); this.paint(); this.say('金鑰清掉了。'); } else if (a === 'mateTry') this.test();
  }
  put(v) { v = v.trim(); if (!this.from || v === this.key) return; if (v) this.s.key[this.s.who] = v; else delete this.s.key[this.s.who]; delete this.s.out[this.s.who]; this.keep(this.s.who); this.save(); this.hang(); this.mi = 0; this.set('idle'); this.paint(); }
  say(t) { this.page.querySelector('.nm').textContent = t; }
  /** 狀態寫成一句話 */
  text(st = this.st, t = '') { const n = this.from?.name; return { out: this.s.who === 'gemini' ? `${n} 今天的免費額度用完了，${at(this.dry || reset())} 恢復。` : `${n} 的額度用完了。`, paid: this.s.who === 'gemini' ? '這把金鑰的專案開了 billing，餘額用完停用了。要用免費額度，請換一把沒開 billing 的專案金鑰。' : `${n} 帳號的餘額用完了。`, key: `${n} 不接受這把金鑰，請檢查有沒有貼錯。`, net: `連不上 ${n}。${t}`, busy: `${n} 這一分鐘用太多了，等一下會自己接回來。`, model: `${n} 現在沒有可以用的語音模型。` }[st] || ''; }
  test() { if (this.input.value !== this.key) this.put(this.input.value); if (!this.key) return this.say('先貼上金鑰。'); this.hang(); this.probe?.close(); delete this.s.out[this.s.who]; this.mi = 0; this.say('正在測試。'); this.trial(); }
  trial() {
    const L = this.probe = new this.from.Line(this.key, { ready: () => { L.close(); this.probe = null; this.set('idle'); this.save(); this.say('可以用。進任務後開麥克風就能說話。'); this.paint(); }, fail: (k, t) => { if (this.probe !== L) return; if ((k === 'out' || k === 'model') && this.next()) return this.trial(); this.probe = null; if (k === 'out') this.dryUp(); this.set(k === 'model' ? 'net' : k); this.say(this.text(k, t)); }, handle() {}, voice() {}, cut() {}, turn() {}, said() {}, call: () => ({}) }, { model: this.from.models[this.mi], prompt: '測試' }); L.open();
  }
  next() { if (this.mi + 1 >= this.from.models.length) return false; this.mi++; this.handle = null; return true; }
  dryUp() { this.mi = 0; this.s.out[this.s.who] = this.s.who === 'gemini' ? reset() : Date.now() + 6 * 3600e3; this.save(); }
  paint() {
    const p = this.page, w = this.s.who, f = this.from; for (const b of p.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.v === (b.parentNode.dataset.k === 'mateOnce' ? this.s.once ? '1' : '' : w)); p.querySelector('.mateq').hidden = !f; for (const a of ['mateTry', 'mateDel']) p.querySelector(`[data-a="n:${a}"]`).hidden = !f; if (f) { if (document.activeElement !== this.input) this.input.value = this.key; const n = p.querySelector('.no'), a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = `到 ${f.site} 拿金鑰`; const w = document.createElement('b'); w.textContent = f.must; n.replaceChildren(w, `${f.note}${this.s.once ? '金鑰不會存下來，關掉或重新整理網頁就要重貼。' : '金鑰加密後存在這台裝置的瀏覽器。別人也會用這台，就選「只用這次」。'}`, a); }
    const b = this.net.p2?.querySelector('[data-a="n:mateSet"]'); if (b) { b.textContent = `語音隊友：${!f || !this.key ? '關' : this.dry ? '沒額度' : SHORT[this.stop] || f.name}`; b.classList.toggle('on', !!f && !!this.key && !this.dry && !this.stop); }
  }
  /** 名單上那位電腦隊友旁邊的字 */
  /** 場上的電腦隊友；第一位能對話，其他的聽他轉達 */
  get crew() { return [...this.net.match?.aides?.values() ?? []]; }
  badge(id) { if (!this.use) return ''; if (this.aide?.id !== id) { const A = this.net.match.aides.get(id)?.ai; return !A ? '' : A.job ? A.job.use ? '操作' : '打目標' : A.hunt ? '進攻' : A.post ? A.post.ok ? '守住' : '前往' : A.mute ? '停火' : ''; } return this.dry ? SHORT.out : this.st === 'idle' ? this.voice.on ? '連線中' : '可通話' : SHORT[this.st] || ''; }
  // ------------------------------------------------------------ 連線
  /** 麥克風開著、場上有人可以講，就連；關掉一陣子就斷 */
  watch() {
    const now = performance.now(), on = this.voice?.on; if (!this.use) { if (this.line) this.hang(); if (this.net.match) return; this.told = null; if (!this.stop) this.set('idle'); return; }
    if (this.told !== this.net.match) { this.told = this.net.match; if (this.dry) this.warn('out'); else if (!on) this.g.hud.toast(this.g.input.device === 'touch' ? '按麥克風，跟電腦隊友說話' : `按 ${this.g.input.key('mic')} 開麥克風，跟電腦隊友說話`, 4); }
    if (on) this.off = now; if (this.line) { if (!on && now - this.off > this.from.idle * 1000) { this.hang(); this.set('idle'); } else if (this.line.ready && !on && now - this.beat > 40000) { this.beat = now; this.line.hear(new Float32Array(640)); } return; }   // 兩分鐘沒送東西會被斷線
    if (on && now > this.rest && !this.dry && !this.stop) this.dial();
  }
  dial() {
    this.set('link'); const m = this.net.match, L = this.line = new this.from.Line(this.key, {
      ready: () => { this.tries = 0; this.beat = this.quiet = performance.now(); this.set('on'); }, fail: (k, t, was) => { if (this.line === L) this.lost(k, t, was); }, handle: x => { this.handle = x; }, call: (n, a) => { try { return this.call(n, a); } catch (e) { console.error('語音隊友', e); return { ok: false, reason: '現在做不到' }; } },
      voice: (x, r) => { const a = this.aide; if (a) this.voice.play(a.id, x, r, true); }, cut: () => this.voice.cut(this.aide?.id), turn: () => { const T = this.talk; if (T && (T.me || performance.now() - T.at > 1200)) this.talk = null; }, said: (who, t) => this.said(who, t),
    }, { model: this.from.models[this.mi], prompt: PROMPT(m.name(this.aide.id), `${this.g.def.chapter || ''} ${this.g.def.title}`.trim(), this.crew.slice(1).map(q => m.name(q.id))), handle: this.handle }); L.open();
  }
  /** 逐字稿一段一段來，先後不一定：玩家的話可能比隊友的回答還晚到。回答開始 1.5 秒後又聽到玩家說話，才算下一輪 */
  said(who, t) {
    t = t.replace(/<[^<>]*>/g, ''); if (!t.trim() || !this.aide) return; const now = performance.now(); let T = this.talk; if (!T || (who === 'you' && T.me && now - Math.max(T.at, T.from) > 1500)) T = this.talk = { you: '', me: '', at: 0, from: 0, n: this.count = (this.count || 0) + 1 };
    if (who === 'you') T.at = now; else T.from ||= now; T[who] += t; const say = s => { s = s.replace(/([\u3000-\u9fff\uff00-\uffef])\s+(?=[\u3000-\u9fff\uff00-\uffef])/g, '$1').trim(); return s.length > 60 ? '…' + s.slice(-60) : s; }; const H = this.g.settings.subs && this.net.match?.hud; if (H) who === 'you' ? H.chat('y' + T.n, this.net.match.me, say(T.you), 'm' + T.n) : H.chat('m' + T.n, this.aide.id, say(T.me));
  }
  hang() { this.talk = null; this.line?.close(); this.line = null; this.voice?.cut(this.aide?.id); }
  lost(k, t, was) {
    this.line = null; const now = performance.now(); if (k === 'move') { this.rest = 0; return; } if (k === 'model' || k === 'out') { if (this.next()) { this.rest = 0; return; } if (k === 'out') this.dryUp(); this.mi = 0; } if (k === 'net' && this.handle && !was) this.handle = null;   // 接不回原來那一段就重新開始
    if (k === 'net' && ++this.tries < 4) { this.rest = now + [0, 1500, 4000, 9000][this.tries]; this.set('link'); return; } this.rest = now + (k === 'busy' ? 60000 : 45000); this.tries = 0; this.set(k === 'model' ? 'net' : k); this.why = t; this.warn(k);
  }
  /** 講一次就好：改回一般隊友，他照樣跟著打 */
  warn(k) { this.g.hud.toast(`${this.text(k)}${k === 'busy' ? '' : '電腦隊友照常一起打。'}`, 5); this.paint(); }
  hear(x) { if (this.line?.ready) { this.beat = performance.now(); this.line.hear(x); } }
  muted() { if (this.line?.ready) this.line.rest(); }
  /** 遊戲裡發生的事，請他說一句。太密就略過 */
  tell(a, t) { const now = performance.now(); if (a !== this.aide || !this.line?.ready || !this.voice.on || now - this.quiet < 6000 || this.voice.heard(a.id)) return; this.quiet = now; this.line.tell(`（${t}）`); }
  // ------------------------------------------------------------ 工具
  call(n, a) { const me = this.aide; if (!me) return { ok: false, reason: '不在場上' }; if (n === 'look') return this.look(me); if (n !== 'order') return { ok: false, reason: '沒有這個動作' }; const C = this.crew, L = { second: [C[1]], third: [C[2]], others: C.slice(1), all: C }[a.who]?.filter(Boolean) ?? [me]; if (!L.length) return { ok: false, reason: '隊上沒有這位隊友' };
    const r = L.map((q, i) => q.dead ? { ok: false, reason: q === me ? '你倒在地上，要玩家先救你' : '他倒在地上，要玩家先救他' } : q.order(a)); if (L.length === 1 && L[0] === me) return r[0];
    return { ok: r.some(x => x.ok), 各人: L.map((q, i) => ({ 誰: q === me ? '你' : this.net.match.name(q.id), ...r[i] })) };
  }
  look(me) {
    const m = this.net.match, p = this.g.player, A = me.ai, side = q => SIDE(Math.atan2(p.pos.x - q.x, p.pos.z - q.z) - p.yaw), f = m.dir.list.filter(f => !f.dead && f.awake && !f.dormant && flat(f.pos, A.pos) < 45 && (this.g.world.sees(A.eye, f.eye(V()), .1) || this.g.world.sees(p.cam, f.eye(V()), .1))).sort((a, b) => flat(a.pos, p.pos) - flat(b.pos, p.pos));
    return { 你: me.dead ? '倒地' : `血 ${Math.ceil(A.hp)}，子彈 ${A.ammo}，${me.doing}`, 玩家: p.dead ? '倒地' : `血 ${Math.ceil(p.hp)}`, 你們相距公尺: Math.round(flat(A.pos, p.pos)), ...(this.crew.length > 1 && { 其他隊友: this.crew.slice(1).map(q => `${m.name(q.id)}：${q.dead ? '倒地' : `血 ${Math.ceil(q.ai.hp)}，${q.doing}`}`) }), 看得到的敵人: f.length, 最近的敵人: f.slice(0, 3).map(q => `${KIND[q.kind] || '敵人'}，玩家的${side(q.pos)} ${Math.round(flat(q.pos, p.pos))} 公尺`), 可以操作的東西: me.uses.map(u => u.label), 要打壞的東西: me.boxes.map(b => b.label), 你的手電筒: m.lamps.has(me.id) ? '開' : '關', 任務目標: `${this.g.hud.el.obt.textContent || '沒有'}${m.mark ? `，玩家的${side(m.mark)} ${Math.round(flat(m.mark, p.pos))} 公尺` : ''}` };
  }
}
