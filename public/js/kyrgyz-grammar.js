// Kyrgyz morphological declension engine (Үндөштүк мыйзамы + consonant assimilation)
// Computes all 6 grammatical cases, plural, and 1st-person singular possessive for any Kyrgyz noun.

const VOWELS = new Set(['а', 'э', 'е', 'и', 'о', 'ө', 'у', 'ү', 'ы', 'я', 'ё', 'ю']);
const VOICELESS = new Set(['п', 'ф', 'к', 'т', 'ш', 'с', 'х', 'ц', 'ч', 'щ']);
const PLURAL_L_CONSONANTS = new Set(['й', 'р']);

function getHarmony(word) {
  const lower = word.toLowerCase();
  let lastVowel = 'а';
  for (let i = lower.length - 1; i >= 0; i--) {
    const ch = lower[i];
    if (VOWELS.has(ch)) {
      lastVowel = ch;
      break;
    }
  }

  // Standard literary Kyrgyz vowel harmony:
  // а, ы, я -> low: а, high: ы
  // э, е, и -> low: е, high: и
  // о, ё    -> low: о, high: у
  // у, ю    -> low: а, high: у  (e.g. сууга, сууда, жумушта, суунун)
  // ө       -> low: ө, high: ү  (e.g. көлгө, көлдө, көлдүн)
  // ү       -> low: ө, high: ү  (e.g. үйгө, үйдө, үйдүн, күнгө)
  if (lastVowel === 'а' || lastVowel === 'ы' || lastVowel === 'я') {
    return { low: 'а', high: 'ы', descRu: 'задний неогублённый', descEn: 'back unrounded' };
  }
  if (lastVowel === 'э' || lastVowel === 'е' || lastVowel === 'и') {
    return { low: 'е', high: 'и', descRu: 'передний неогублённый', descEn: 'front unrounded' };
  }
  if (lastVowel === 'о' || lastVowel === 'ё') {
    return { low: 'о', high: 'у', descRu: 'задний огублённый (о)', descEn: 'back rounded (о)' };
  }
  if (lastVowel === 'у' || lastVowel === 'ю') {
    return { low: 'а', high: 'у', descRu: 'задний огублённый (у → а/у)', descEn: 'back rounded (у → а/у)' };
  }
  if (lastVowel === 'ө') {
    return { low: 'ө', high: 'ү', descRu: 'передний огублённый (ө)', descEn: 'front rounded (ө)' };
  }
  return { low: 'ө', high: 'ү', descRu: 'передний огублённый (ү → ө/ү)', descEn: 'front rounded (ү → ө/ү)' };
}

function getEndingType(word) {
  const lower = word.toLowerCase().replace(/[ьъ]+$/g, '');
  const last = lower[lower.length - 1] || '';
  if (VOWELS.has(last)) return { kind: 'vowel', last };
  if (VOICELESS.has(last)) return { kind: 'voiceless', last };
  return { kind: 'voiced', last };
}

export function declineKyrgyzNoun(rawWord) {
  const word = (rawWord || '').trim();
  if (!word) return null;

  const { low, high, descRu, descEn } = getHarmony(word);
  const { kind, last } = getEndingType(word);

  let genC, datC, accC, locC, ablC, plurC;

  if (kind === 'vowel') {
    genC = 'н';
    datC = 'г';
    accC = 'н';
    locC = 'д';
    ablC = 'д';
    plurC = 'л';
  } else if (kind === 'voiceless') {
    genC = 'т';
    datC = 'к';
    accC = 'т';
    locC = 'т';
    ablC = 'т';
    plurC = 'т';
  } else {
    genC = 'д';
    datC = 'г';
    accC = 'д';
    locC = 'д';
    ablC = 'д';
    plurC = PLURAL_L_CONSONANTS.has(last) ? 'л' : 'д';
  }

  // 1st person singular possessive ("менин ...") with intervocalic к→г, п→б voicing
  let possStem = word;
  let poss1sg;
  if (kind === 'vowel') {
    poss1sg = `${word}м`;
  } else {
    if (last === 'к') possStem = word.slice(0, -1) + 'г';
    else if (last === 'п') possStem = word.slice(0, -1) + 'б';
    poss1sg = `${possStem}${high}м`;
  }

  const endDescRu =
    kind === 'vowel' ? 'гласный' : kind === 'voiceless' ? 'глухой согласный' : 'звонкий/сонорный';
  const endDescEn =
    kind === 'vowel' ? 'vowel' : kind === 'voiceless' ? 'voiceless consonant' : 'voiced/sonorant';

  return {
    stem: word,
    harmony: { low, high, descRu, descEn, endDescRu, endDescEn },
    plural: `${word}${plurC}${low}р`,
    poss1sg,
    cases: [
      { id: 'nom', ky: 'Атооч', ru: 'Именительный', en: 'Nominative', q: 'Ким? Эмне?', form: word, suffix: '—' },
      { id: 'gen', ky: 'Илик', ru: 'Родительный', en: 'Genitive', q: 'Кимдин? Эмненин?', form: `${word}${genC}${high}н`, suffix: `-${genC}${high}н` },
      { id: 'dat', ky: 'Барыш', ru: 'Дательный', en: 'Dative', q: 'Кимге? Кайда?', form: `${word}${datC}${low}`, suffix: `-${datC}${low}` },
      { id: 'acc', ky: 'Табыш', ru: 'Винительный', en: 'Accusative', q: 'Кимди? Эмнени?', form: `${word}${accC}${high}`, suffix: `-${accC}${high}` },
      { id: 'loc', ky: 'Жатыш', ru: 'Местный', en: 'Locative', q: 'Кимде? Кайда?', form: `${word}${locC}${low}`, suffix: `-${locC}${low}` },
      { id: 'abl', ky: 'Чыгыш', ru: 'Исходный', en: 'Ablative', q: 'Кимден? Кайдан?', form: `${word}${ablC}${low}н`, suffix: `-${ablC}${low}н` },
    ],
  };
}
