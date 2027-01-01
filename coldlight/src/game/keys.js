/** 鍵盤按鍵：每個動作一顆，玩家可以在「設定 → 鍵盤按鍵」改。存在 settings.keys，只記改過的：{ jump: 'KeyB' }。 */
export const ACTS = [['f', '前進', 'KeyW'], ['b', '後退', 'KeyS'], ['l', '往左', 'KeyA'], ['r', '往右', 'KeyD'], ['jump', '跳躍', 'Space'], ['sprint', '衝刺', 'ShiftLeft'], ['crouch', '蹲下', 'KeyC'], ['reload', '換彈', 'KeyR'], ['use', '互動', 'KeyE'], ['nade', '手榴彈', 'KeyG'], ['meteor', '隕石法陣', 'KeyX'], ['hydra', '多頭蛇', 'KeyH'], ['melee', '近戰', 'KeyV'], ['swap', '切換武器', 'KeyQ'], ['w1', '步槍', 'Digit1'], ['pistol', '手槍', 'Digit2'], ['flame', '火焰槍', 'Digit3'], ['w2', '火箭筒', 'Digit4'], ['snipe', '狙擊槍', 'Digit5'], ['zin', '狙擊鏡放大', 'Equal'], ['zout', '狙擊鏡縮小', 'Minus'], ['light', '手電筒', 'KeyF'], ...(__SOLO__ ? [] : [['mic', '麥克風', 'KeyT']]), ['pause', '暫停', 'KeyP']];
/** 固定的備用鍵。玩家把這顆指定給別的動作時就讓出來；Esc 永遠是暫停 */
const SPARE = { ArrowUp: 'f', ArrowDown: 'b', ArrowLeft: 'l', ArrowRight: 'r', Tab: 'info' };
/** 不能指定的鍵：會叫出瀏覽器或系統的功能（Ctrl+W 會直接關掉分頁） */
const TAKEN = /^(Escape|Tab|Control|Alt|Meta|OS|ContextMenu|F\d|PrintScreen|Lang|Convert|NonConvert|KanaMode|Fn|Browser|Audio|Media|Launch|Power|Sleep|WakeUp|$)/;
const NAME = { Space: '空白鍵', ShiftLeft: '左 SHIFT', ShiftRight: '右 SHIFT', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'ENTER', Backspace: 'BACKSPACE', CapsLock: 'CAPS', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', Insert: 'INSERT', Delete: 'DELETE', Home: 'HOME', End: 'END', PageUp: 'PAGE UP', PageDown: 'PAGE DOWN', NumpadAdd: '九宮格 +', NumpadSubtract: '九宮格 -', NumpadMultiply: '九宮格 *', NumpadDivide: '九宮格 /', NumpadDecimal: '九宮格 .', NumpadEnter: '九宮格 ENTER' };
export const label = c => NAME[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, '九宮格 '), usable = c => typeof c === 'string' && c !== 'Unidentified' && !TAKEN.test(c);
export const codeOf = (keys, a) => usable(keys?.[a]) ? keys[a] : ACTS.find(k => k[0] === a)?.[2] ?? '';
/** 按鍵 → 動作。玩家自己改過的優先：之後新增的動作，預設鍵不會蓋掉他正在用的 */
export function keymap(keys) { const m = { ...SPARE }; if (codeOf(keys, 'sprint') === 'ShiftLeft') m.ShiftRight = 'sprint'; for (const own of [false, true]) for (const [a] of ACTS) if (usable(keys?.[a]) === own) m[codeOf(keys, a)] = a; m.Escape = 'pause'; return m; }
/** 把動作 a 改成 code。這顆鍵原本有別的動作在用，就兩個對調，不會有哪個動作沒有鍵；回傳新的設定和被對調的動作名稱 */
export function assign(keys, a, code) {
  const was = codeOf(keys, a), o = { ...keys, [a]: code }, hit = ACTS.find(([b]) => b !== a && codeOf(keys, b) === code); if (hit) o[hit[0]] = was;
  for (const [b, , d] of ACTS) if (o[b] === d) delete o[b]; return { keys: o, swapped: hit?.[1] };
}
