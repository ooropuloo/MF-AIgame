// 存檔與畫面中斷復原：node tools/test/save.mjs <截圖前綴> [--base=網址] [--touch]
// 走一次：開始任務 → 打到檢查點 → 強制收走 WebGL → 看到提示 → 重新載入 → 繼續任務 → 回到同一個檢查點；另測切到背景會不會自動暫停
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from '../pw.mjs';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), pre = a.find(x => !x.startsWith('--')), T = !!opt.touch;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aigame_save_')), b = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: T ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: T, isMobile: T, deviceScaleFactor: T ? 2 : 1, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--disable-features=OptimizationGuideModelDownloading'] });
let bad = 0; const errs = [], ok = (n, v, x = '') => { console.log(v ? '通過' : '失敗', n, x); if (!v) bad++; }, press = (p, s) => T ? p.tap(s) : p.click(s);
try {
  const p = b.pages()[0] || await b.newPage(); await p.routeWebSocket(/\?token=/, () => {}); /* 開發伺服器的自動重載：別人改檔時不要把測試頁重新整理 */ p.on('pageerror', e => errs.push(e.message));
  const ready = () => p.waitForFunction('window.G && G.ready', null, { timeout: 120000 }), on = n => p.evaluate(`G.hud.on === ${JSON.stringify(n)}`), label = () => p.evaluate(`document.querySelector('.menu [data-a=play]').innerText.replace(/\\s+/g, ' ').trim()`), url = `${opt.base || 'http://127.0.0.1:6100/'}?q=low`;
  await p.goto(url); await ready(); ok('第一次開啟顯示「開始任務」', await label() === '開始任務', await label());
  await press(p, '.menu [data-a=play]'); await p.waitForFunction(`G.state === 'play'`, null, { timeout: 60000 }); await p.waitForTimeout(600);
  await p.evaluate(`G.god = true; G.stats.kills = 7; G.time = 123; G.mission.cancel(); G.begin(2, G.cp); G.saveCheckpoint(2);`); const want = await p.evaluate(`({ stage: G.cp.stage, id: G.def.id, name: G.def.stages[2].name })`);
  await p.evaluate(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));`); await p.waitForTimeout(300); ok('切到背景自動暫停', await on('pause')); await p.evaluate(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));`);
  await p.evaluate(`G.e.r.getContext().getExtension('WEBGL_lose_context').loseContext()`); await p.waitForTimeout(500); ok('畫面中斷顯示提示', await on('lost')); if (pre) await p.screenshot({ path: pre + '1_lost.png' });
  await Promise.all([p.waitForNavigation({ timeout: 60000 }), press(p, '[data-a=reload]')]); await ready(); const l2 = await label(); ok('重新載入後顯示「繼續任務」與檢查點', l2.startsWith('繼續任務') && l2.includes(want.name), l2); if (pre) await p.screenshot({ path: pre + '2_menu.png' });
  await press(p, '.menu [data-a=play]'); await p.waitForFunction(`G.state === 'play'`, null, { timeout: 60000 }); await p.waitForTimeout(1500); const s = await p.evaluate(`({ stage: G.mission.stage, id: G.def.id, kills: G.stats.kills, time: G.time, ammo: G.combat.ammo, err: G.lastError || null })`);
  ok('回到同一個檢查點', s.stage === want.stage && s.id === want.id, JSON.stringify(s)); ok('時間與擊殺數接續', s.kills >= 7 && s.time >= 123); if (pre) await p.screenshot({ path: pre + '3_play.png' });
  await p.evaluate(`G.pause()`); await p.evaluate(`G.menu()`); ok('離開任務後選單仍可繼續', (await label()).startsWith('繼續任務')); await p.evaluate(`G.action('level', 0)`); await p.waitForFunction(`G.state === 'play'`, null, { timeout: 60000 }); ok('從「選擇章節」進入是從頭開始', await p.evaluate(`G.mission.stage === 0 && !(G.save.cp && G.save.cp.cp.stage > 0)`)); ok('沒有程式錯誤', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { console.log('步驟失敗', e.message.slice(0, 500)); bad++; } finally { await b.close(); await new Promise(r => setTimeout(r, 600)); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 400 }); } catch { console.log('暫存夾沒刪乾淨', dir); } }
process.exit(bad ? 1 : 0);
