// 觸控按鈕的圖示：24×24，線寬一致，跟著文字顏色走
const P = {
  fire: '<g transform="rotate(45 12 12)"><path d="M12 1.6c2.5 2.1 3.7 4.9 3.7 8.1v2.9H8.3V9.7c0-3.2 1.2-6 3.7-8.1z"/><path d="M8.3 14.1h7.4v6H8.3zM7.7 21.3h8.6v1.5H7.7z"/></g>',
  ads: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7.4"/><path d="M12 1.8v6.4M12 15.8v6.4M1.8 12h6.4M15.8 12h6.4"/></g><circle cx="12" cy="12" r="1.35"/>',
  reload: '<g fill="none" stroke="currentColor" stroke-width="2.1"><path d="M20.2 13.2A8.4 8.4 0 0 1 5.3 17"/><path d="M3.8 10.8A8.4 8.4 0 0 1 18.7 7"/></g><path d="M20.9 2.8v6.6h-6.6zM3.1 21.2v-6.6h6.6z"/><path d="M12 7.3c1.2 1 1.7 2.2 1.7 3.6v5h-3.4v-5c0-1.4.5-2.6 1.7-3.6z"/>',
  crouch: '<circle cx="14.6" cy="5" r="2.5"/><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M12.8 9.6l-4.4 4.9 6.6.7-1.2 5.6M8.4 14.5l-3 5.9h3.2M13 10l3.6 2.6 3-.8"/>',
  jump: '<circle cx="13" cy="4.4" r="2.5"/><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M12 9.1l-1.3 4.5 4 1.3-.6 3.9M10.7 13.6l-3.1 2.1-3.6-1.3"/><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12.1 9l4.7-1.7 1.7-5M11.7 9L7.8 7.5 6.2 3.9"/><path d="M6.6 22.2h11.2v1.5H6.6z"/>',
  nade: '<path d="M10.3 5.2h4.2v2.6h-4.2z"/><path d="M12.2 8.8c3.6 0 6.2 2.9 6.2 6.6 0 3.8-2.6 6.9-6.2 6.9S6 19.2 6 15.4c0-3.7 2.6-6.6 6.2-6.6z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M10.6 4.2h5.6l3.4 6.2"/><circle cx="7.4" cy="4.9" r="2.3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  melee: '<path d="M4.6 9.2c0-1 .8-1.8 1.8-1.8s1.8.8 1.8 1.8v2.6H4.6zM9 7.6c0-1 .8-1.8 1.8-1.8s1.8.8 1.8 1.8v4.2H9zM13.4 7.6c0-1 .8-1.8 1.8-1.8S17 6.6 17 7.600v4.200h-3.600zM17.8 9.200c0-1 .7-1.7 1.6-1.700s1.6.7 1.6 1.700v2.600h-3.200z"/><path d="M4.6 12.800H12c1.3 0 2.3 1 2.3 2.2 0 1.2-1 2.2-2.3 2.200H9.800v1h2.400c1.9 0 3.3-1.4 3.3-3.2 0-.8-.3-1.6-.8-2.200H21v2.600c0 1.9-.9 3.5-2.3 4.500V21.800H7.300v-2.300c-1.7-1-2.7-2.7-2.7-4.700z"/>',
  use: '<path d="M9 3.600c0-1 .8-1.8 1.8-1.800s1.8.8 1.8 1.800v6.200c.3-.5.8-.8 1.4-.8.9 0 1.6.6 1.7 1.5.3-.4.8-.6 1.3-.6.9 0 1.6.7 1.7 1.5.3-.2.6-.3.9-.3.9 0 1.7.8 1.7 1.700v3.600c0 3.3-2.5 5.8-5.8 5.800h-1.700c-1.9 0-3.4-.8-4.6-2.300l-4.5-5.700c-.6-.8-.5-1.9.3-2.5.7-.6 1.7-.5 2.4.1L9 13.200z"/>',
  swap: '<path d="M16 2.600l6 5-6 5V9.200H3V6h13zM8 11.400v3.400h13V18H8v3.400l-6-5z"/>',
  light: '<path d="M2.2 9.600h9.200l3.8-2.400v9.600l-3.8-2.400H2.200z"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M18 12h4M17.7 7.800l3.2-2M17.7 16.200l3.2 2"/>',
  mic: '<rect x="8.6" y="1.8" width="6.8" height="12" rx="3.4"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M5 11.400a7 7 0 0 0 14 0M12 18.400v3.200M8.4 21.800h7.2"/>',
  pause: '<path d="M7 4.500h3.500v15H7zM13.5 4.500H17v15h-3.500z"/>',
};
/** 手機操作說明的順序 */
export const TOUCH = [['fire', '開火（左右各一顆）'], ['ads', '開鏡'], ['reload', '換彈'], ['nade', '手榴彈'], ['melee', '近戰'], ['crouch', '蹲下'], ['jump', '跳躍'], ['use', '互動'], ['swap', '切換武器'], ['light', '手電筒'], ...(__SOLO__ ? [] : [['mic', '麥克風（多人）']]), ['pause', '暫停']];
export const icon = k => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[k] || P[k.replace(/L$/, '')]}</svg>`;
