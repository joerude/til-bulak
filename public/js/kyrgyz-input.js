// Kyrgyz typing helpers:
// 1) Quick shortcuts (o' -> ө, u' -> ү, n' -> ң) that work anytime in Kyrgyz inputs
// 2) Full optional Latin -> Kyrgyz Cyrillic phonetic transliteration
// 3) On-screen Kyrgyz Cyrillic keyboard layout

export const KYRGYZ_KB_ROWS = [
  ['й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ү'],
  ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э', 'ө'],
  ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю', 'ң', 'ё', 'ъ'],
];

export const SPECIAL_KYRGYZ_LETTERS = new Set(['ө', 'ү', 'ң', 'Ө', 'Ү', 'Ң']);

// Applies lightweight apostrophe shortcuts for ө, ү, ң without changing Cyrillic
export function applySpecialShortcuts(text) {
  return text
    .replace(/o'|о'/g, 'ө')
    .replace(/O'|О'/g, 'Ө')
    .replace(/u'|у'/g, 'ү')
    .replace(/U'|У'/g, 'Ү')
    .replace(/n'|н'/g, 'ң')
    .replace(/N'|Н'/g, 'Ң');
}

const DIGRAPHS = [
  ['Sh', 'Ш'], ['SH', 'Ш'], ['sh', 'ш'],
  ['Ch', 'Ч'], ['CH', 'Ч'], ['ch', 'ч'],
  ['Zh', 'Ж'], ['ZH', 'Ж'], ['zh', 'ж'],
  ['Ng', 'Ң'], ['NG', 'Ң'], ['ng', 'ң'],
  ['Ya', 'Я'], ['YA', 'Я'], ['ya', 'я'],
  ['Yu', 'Ю'], ['YU', 'Ю'], ['yu', 'ю'],
  ['Yo', 'Ё'], ['YO', 'Ё'], ['yo', 'ё'],
  ["O'", 'Ө'], ["o'", 'ө'],
  ["U'", 'Ү'], ["u'", 'ү'],
  ["N'", 'Ң'], ["n'", 'ң'],
];

const SINGLE_MAP = {
  a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', j: 'ж', z: 'з',
  i: 'и', y: 'ы', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п',
  r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', c: 'ц', q: 'к',
  w: 'в', x: 'х', ö: 'ө', ü: 'ү', ñ: 'ң',
  A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', E: 'Е', J: 'Ж', Z: 'З',
  I: 'И', Y: 'Ы', K: 'К', L: 'Л', M: 'М', N: 'Н', O: 'О', P: 'П',
  R: 'Р', S: 'С', T: 'Т', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', Q: 'К',
  W: 'В', X: 'Х', Ö: 'Ө', Ü: 'Ү', Ñ: 'Ң',
};

// Converts Latin phonetic text to Kyrgyz Cyrillic
export function transliterateToKyrgyz(text) {
  let out = text;
  for (const [lat, cyr] of DIGRAPHS) {
    out = out.split(lat).join(cyr);
  }
  let res = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    res += SINGLE_MAP[ch] ?? ch;
  }
  return res;
}

export function insertAtCursor(el, text) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, start) + text + el.value.slice(end);
  const pos = start + text.length;
  el.setSelectionRange(pos, pos);
  el.focus();
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function normalizeKyrgyzAnswer(str) {
  return (str || '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:«»"“”()—–-]/g, '')
    .replace(/\s+/g, ' ');
}
