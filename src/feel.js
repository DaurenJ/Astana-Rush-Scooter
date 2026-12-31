// Вибрация: дорога чувствуется пальцем. Слабый толчок не обрывает сильный.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let until = 0, level = 0;
const KINDS = {                       // [сила, рисунок мс, тип для Telegram]
  grab: [1, 9, 'soft'], line: [2, 13, 'light'], slip: [2, 11, 'soft'], scrape: [3, 18, 'rigid'], pass: [3, 20, 'light'],
  land: [3, 20, 'medium'], curb: [4, [24, 26, 14], 'medium'], trip: [5, 38, 'medium'], side: [6, [42, 28, 18], 'heavy'],
  car: [7, [75, 35, 30], 'heavy'], heavy: [8, [110, 40, 45], 'heavy'], fatal: [9, [150, 50, 80], 'heavy'],
};
export function feel(kind) {
  const k = KINDS[kind] || KINDS.trip; if (calm.matches) return;
  const now = performance.now(); if (now < until && k[0] <= level) return;
  level = k[0]; until = now + (Array.isArray(k[1]) ? k[1].reduce((a, b) => a + b, 0) : k[1]) + 24;
  try {
    const tg = globalThis.__astanaTelegram?.active && globalThis.Telegram?.WebApp?.HapticFeedback;
    if (tg) tg.impactOccurred(k[2]); else navigator.vibrate?.(k[1]);
  } catch { /* необязательная вибрация */ }
}
