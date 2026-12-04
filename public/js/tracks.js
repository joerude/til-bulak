// Adaptive 3-path learning tracks, bilingual UI chrome (RU / RU·KY / KY, extensible for EN),
// and culturally grounded behavioral-science progress & reward system for Тил Булак.

export const TRACKS = [
  {
    id: 'beginner',
    kicker: 'Маршрут 01 · Старт с русского',
    titleRu: 'Начинаю с нуля (знаю только русский)',
    titleKy: 'Нөлдөн баштайм (орус тили аркылуу)',
    subtitleRu:
      'Интерфейс и все пояснения на русском языке. Короткие ежедневные шаги: базовый словарь, бытовые слова, первые падежи и простые тексты.',
    subtitleKy:
      'Интерфейс орусча түшүндүрмөлөр менен: негизги сөздөр, жөнөкөй жөндөмөлөр жана кыска тексттер.',
    badgeRu: 'Новичок · RU интерфейс',
    badgeKy: 'Башталгыч',
    defaultUiLang: 'ru',
    defaultRefLang: 'ru',
    dailyGoal: 8,
    recommendedDecks: ['loanword-replace', 'taza-kyrgyzcha', 'cuisine-table', 'home-city', 'everyday-nuance'],
    defaultGrammarFilter: 'cases',
    recommendedReadingId: 'read-jailoo',
    planSteps: [
      {
        id: 'cards',
        target: 5,
        titleRu: 'Пройти 5 базовых карточек',
        titleKy: '5 негизги карточка кайталоо',
        subRu: 'Подборка «Таза кыргызча» — самые частые слова с переводом',
        subKy: '«Таза кыргызча» топтомунан күнүмдүк сөздөр',
        action: { view: 'flashcards', deck: 'taza-kyrgyzcha', lexiconTab: 'cards' },
      },
      {
        id: 'drills',
        target: 3,
        titleRu: 'Решить 3 упражнения на падежи',
        titleKy: 'Жөндөмө боюнча 3 көнүгүү аткаруу',
        subRu: 'Простые окончания с пошаговым объяснением на русском',
        subKy: '6 жөндөмө жана үндөштүк көнүгүүлөрү',
        action: { view: 'grammar', grammarFilter: 'cases' },
      },
      {
        id: 'pure',
        target: 4,
        titleRu: 'Угадать 4 слова в тренажёре «Таза сөз»',
        titleKy: '«Таза сөз» сынагынан 4 сөз табуу',
        subRu: 'Заменяем знакомые русские слова на кыргызские',
        subKy: 'Орусча сөздөрдүн таза кыргызчасын тандоо',
        action: { view: 'flashcards', lexiconTab: 'pure' },
      },
    ],
  },
  {
    id: 'heritage',
    kicker: 'Маршрут 02 · Знаю на слух, хочу говорить чисто',
    titleRu: 'Понимаю кыргызский, но путаюсь и говорю с кальками',
    titleKy: 'Кыргызча түшүнөм, бирок эркин жана таза сүйлөгүм келет',
    subtitleRu:
      'Двуязычный интерфейс (кыргызский + русский). Главный упор: убрать русские кальки, освоить окончания падежей, расширить активный словарь и начать писать/говорить.',
    subtitleKy:
      'Эки тилдүү багыттоо: калькалардан арылуу, так сүйлөө, «Калка → Таза сөз» жана күнүмдүк машыгуу.',
    badgeRu: 'Практик · KY + RU',
    badgeKy: 'Өркүндөтүү · KY+RU',
    defaultUiLang: 'ru-ky',
    defaultRefLang: 'ru',
    dailyGoal: 10,
    recommendedDecks: [
      'loanword-replace',
      'confusables-ortho',
      'everyday-nuance',
      'connectors-time',
      'work-tech',
    ],
    defaultGrammarFilter: 'calquefree',
    recommendedReadingId: 'read-calquefree',
    planSteps: [
      {
        id: 'pure',
        target: 5,
        titleRu: 'Пройти 5 пар «Калка → Таза сөз»',
        titleKy: '«Калка → Таза сөз» боюнча 5 сөз табуу',
        subRu: 'Быстрая замена привычных русских слов на чистый кыргызский',
        subKy: 'Күнүмдүк калкаларды таза кыргызчага алмаштыруу',
        action: { view: 'flashcards', lexiconTab: 'pure' },
      },
      {
        id: 'drills',
        target: 4,
        titleRu: 'Решить 4 задания «Калькасыз тил»',
        titleKy: '«Калькасыз тил» боюнча 4 көнүгүү',
        subRu: 'Учимся строить естественные кыргызские фразы без дословного перевода',
        subKy: 'Табигый кыргызча сүйлөм түзүү машыгуусу',
        action: { view: 'grammar', grammarFilter: 'calquefree' },
      },
      {
        id: 'reading',
        target: 1,
        titleRu: 'Прочитать 1 текст с разбором слов',
        titleKy: '1 текст окуп, сөздөрдү текшерүү',
        subRu: 'Нажимайте на подчёркнутые слова для мгновенного перевода',
        subKy: 'Сөздү басып маанисин көрүү жана түшүнүктү текшерүү',
        action: { view: 'reading', readingId: 'read-calquefree' },
      },
    ],
  },
  {
    id: 'native',
    kicker: 'Багыт 03 · Эркин сүйлөгөн носитель',
    titleRu: 'Хорошо знаю кыргызский — хочу отточить стиль и грамотность',
    titleKy: 'Кыргызча эркин сүйлөйм — орфографияны жана сөз байлыгын тереңдетем',
    subtitleRu:
      'Интерфейс на кыргызском. Орфография 2019 («Туура жаз»), фразеологизмы, пословицы, эпос, традиционный календарь, редкая лексика и свободное письмо.',
    subtitleKy:
      'Толук кыргызча интерфейс: 2019-жылкы орфография («Туура жаз»), фразеологизмдер, эпос, ай аттары, этимология жана эркин жазуу.',
    badgeRu: 'Носитель · KY',
    badgeKy: 'Эркин · KY',
    defaultUiLang: 'ky',
    defaultRefLang: 'both',
    dailyGoal: 12,
    recommendedDecks: ['confusables-ortho', 'idioms', 'epos-nark', 'kyrgyz-calendar', 'fauna-nature', 'proverbs'],
    defaultGrammarFilter: 'orthography',
    recommendedReadingId: 'read-months',
    planSteps: [
      {
        id: 'drills',
        target: 5,
        titleRu: 'Решить 5 тестов «Туура жаз» (орфография)',
        titleKy: '«Туура жаз» боюнча 5 орфографиялык тест',
        subRu: 'Тонкости словаря Карасаева 2019 и частые ошибки в письме',
        subKy: '2019-жылкы орфографиялык сөздүктүн так эрежелери',
        action: { view: 'grammar', grammarFilter: 'orthography' },
      },
      {
        id: 'cards',
        target: 5,
        titleRu: 'Повторить 5 редких слов или идиом',
        titleKy: '5 сейрек сөз же фразеологизм кайталоо',
        subRu: 'Подборка «Чаташтырба! Сөз тактыгы» или «Эпос жана нарк»',
        subKy: '«Чаташтырба! Сөз тактыгы» жана «Эпос жана нарк»',
        action: { view: 'flashcards', deck: 'confusables-ortho', lexiconTab: 'cards' },
      },
      {
        id: 'journal',
        target: 1,
        titleRu: 'Написать короткую заметку в дневнике',
        titleKy: 'Күндөлүккө 1 кыска ой жазуу',
        subRu: 'Закрепляем чистую письменную речь на практике',
        subKy: 'Таза жазуу көндүмүн күн сайын бышыктоо',
        action: { view: 'journal' },
      },
    ],
  },
];

export function getTrack(trackId) {
  return TRACKS.find((t) => t.id === trackId) || TRACKS[1];
}

// === Culturally Grounded Behavioral Reward System: "Булак тепкичтери" (7 Water-Journey Ranks) ===
// Rooted in the name "Тил Булак" (Spring of Language): Drops (Тамчы) -> Spring -> Stream -> River -> Lake -> Pass -> Master of Word.
export const RANKS = [
  {
    id: 'tamchy',
    minDrops: 0,
    ky: 'Тамчы',
    ru: 'Капля',
    descRu: 'Первые шаги у истока языка',
    descKy: 'Тил булагына алгачкы кадам',
  },
  {
    id: 'bulak',
    minDrops: 25,
    ky: 'Булак',
    ru: 'Родник',
    descRu: 'Сформировался устойчивый старт',
    descKy: 'Күндүк машыгуу ыргагы калыптанды',
  },
  {
    id: 'aryk',
    minDrops: 75,
    ky: 'Арык',
    ru: 'Поток',
    descRu: 'Уверенные фразы и живые падежи',
    descKy: 'Сүйлөмдөр жана жөндөмөлөр жатыга баштады',
  },
  {
    id: 'daryya',
    minDrops: 160,
    ky: 'Дарыя',
    ru: 'Река',
    descRu: 'Свободная речь без русских калек',
    descKy: 'Калькасыз таза сүйлөө деңгээли',
  },
  {
    id: 'kol',
    minDrops: 300,
    ky: 'Көл',
    ru: 'Озеро',
    descRu: 'Глубокий словарь и уверенное чтение',
    descKy: 'Кең сөздүк кор жана эркин окуу',
  },
  {
    id: 'ashuu',
    minDrops: 520,
    ky: 'Ашуу',
    ru: 'Перевал',
    descRu: 'Точная орфография и нюансы стиля',
    descKy: 'Так орфография жана көркөм стиль',
  },
  {
    id: 'chechen',
    minDrops: 850,
    ky: 'Чечен',
    ru: 'Мастер слова',
    descRu: 'Высшая ступень владения речью',
    descKy: 'Сөз өнөрүнүн жогорку тепкичи',
  },
];

export function getRankProgress(drops = 0) {
  let current = RANKS[0];
  let next = RANKS[1];
  for (let i = 0; i < RANKS.length; i += 1) {
    if (drops >= RANKS[i].minDrops) {
      current = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  const index = RANKS.indexOf(current);
  if (!next) {
    return { current, next: null, index, totalRanks: RANKS.length, ratio: 1, remaining: 0 };
  }
  const span = next.minDrops - current.minDrops;
  const into = drops - current.minDrops;
  return {
    current,
    next,
    index,
    totalRanks: RANKS.length,
    ratio: Math.max(0, Math.min(1, into / span)),
    remaining: Math.max(0, next.minDrops - drops),
  };
}

// === Behavioral Milestones (Endowed Progress + Zeigarnik Effect + Mastery Competence) ===
export function evaluateMilestones(state, { masteredCount = 0, todayTotal = 0, dailyGoal = 10, effectiveStreak = 0 }) {
  const gStats = state.grammarStats || { attempted: 0, correct: 0, byCategory: {} };
  const orthoCorrect = gStats.byCategory?.['Туура жаз']?.correct || 0;
  const calqueCorrect = gStats.byCategory?.['Калькасыз тил']?.correct || 0;
  const pureCorrect = state.pureQuizStats?.correct || 0;
  const cleanSpeechScore = pureCorrect + calqueCorrect;
  const readDone = (state.completedReadings || []).length;
  const journalCount = (state.journalEntries || []).length;
  const totalDrops = state.drops || 0;

  return [
    {
      id: 'first-drop',
      titleKy: 'Биринчи тамчы',
      titleRu: 'Первая капля',
      descRu: 'Сделать первое упражнение или карточку',
      descKy: 'Алгачкы карточканы же көнүгүүнү аткаруу',
      current: Math.min(1, totalDrops),
      target: 1,
      done: totalDrops >= 1,
    },
    {
      id: 'daily-spring',
      titleKy: 'Күндүк булак',
      titleRu: 'Дневной родник',
      descRu: 'Закрыть дневную цель на 100%',
      descKy: 'Күндүк норманы толук аткаруу',
      current: Math.min(dailyGoal, todayTotal),
      target: dailyGoal,
      done: todayTotal >= dailyGoal || Boolean((state.unlockedMilestones || []).includes('daily-spring')),
    },
    {
      id: 'three-day-rhythm',
      titleKy: 'Үч күн катар',
      titleRu: 'Ритм 3 дня',
      descRu: 'Заниматься 3 дня подряд (с мягкой защитой пропуска)',
      descKy: '3 күн катары менен машыгуу',
      current: Math.min(3, effectiveStreak),
      target: 3,
      done: effectiveStreak >= 3 || Boolean((state.unlockedMilestones || []).includes('three-day-rhythm')),
    },
    {
      id: 'clean-speech',
      titleKy: 'Калкадан таза',
      titleRu: 'Без калек',
      descRu: '10 верных ответов в «Таза сөз» и «Калькасыз тил»',
      descKy: '«Таза сөз» жана «Калькасыз тилден» 10 туура жооп',
      current: Math.min(10, cleanSpeechScore),
      target: 10,
      done: cleanSpeechScore >= 10,
    },
    {
      id: 'ortho-keeper',
      titleKy: 'Туура жаз чебери',
      titleRu: 'Мастер «Туура жаз»',
      descRu: '10 верных ответов по орфографии 2019',
      descKy: '«Туура жаз» бөлүмүнөн 10 туура жооп',
      current: Math.min(10, orthoCorrect),
      target: 10,
      done: orthoCorrect >= 10,
    },
    {
      id: 'word-collector',
      titleKy: 'Сөз жыйноочу',
      titleRu: 'Собиратель слов',
      descRu: 'Закрепить 15 слов в долговременной памяти',
      descKy: '15 сөздү туруктуу өздөштүрүү',
      current: Math.min(15, masteredCount),
      target: 15,
      done: masteredCount >= 15,
    },
    {
      id: 'reader',
      titleKy: 'Окурман',
      titleRu: 'Читатель',
      descRu: 'Прочитать 3 текста целиком',
      descKy: '3 текстти толук окуп бүтүрүү',
      current: Math.min(3, readDone),
      target: 3,
      done: readDone >= 3,
    },
    {
      id: 'writer',
      titleKy: 'Жазуучу',
      titleRu: 'Автор',
      descRu: 'Сделать 3 записи в дневнике',
      descKy: 'Күндөлүккө 3 жазма калтыруу',
      current: Math.min(3, journalCount),
      target: 3,
      done: journalCount >= 3,
    },
  ];
}

// === Adaptive UI Chrome Dictionary (RU / RU·KY / KY — ready for future EN) ===
const UI_STRINGS = {
  nav_home: { ru: 'Сегодня', 'ru-ky': 'Сегодня', ky: 'Бүгүн' },
  nav_lexicon: { ru: 'Словарь', 'ru-ky': 'Словарь', ky: 'Сөздүк' },
  nav_grammar: { ru: 'Падежи', 'ru-ky': 'Падежи', ky: 'Жөндөмө' },
  nav_reading: { ru: 'Чтение', 'ru-ky': 'Чтение', ky: 'Окуу' },
  nav_journal: { ru: 'Дневник', 'ru-ky': 'Дневник', ky: 'Жазуу' },

  greeting_morning: { ru: 'Доброе утро · Кутман таң.', 'ru-ky': 'Кутман таң. · Доброе утро', ky: 'Кутман таң.' },
  greeting_day: { ru: 'Добрый день · Кутман күн.', 'ru-ky': 'Кутман күн. · Добрый день', ky: 'Кутман күн.' },
  greeting_evening: { ru: 'Добрый вечер · Кутман кеч.', 'ru-ky': 'Кутман кеч. · Добрый вечер', ky: 'Кутман кеч.' },

  wotd_kicker: { ru: 'Слово дня · Күндүн сөзү', 'ru-ky': 'Күндүн сөзү · Слово дня', ky: 'Күндүн сөзү' },
  daily_plan_title: { ru: 'План на сегодня', 'ru-ky': 'Бүгүнкү маршрут · План', ky: 'Бүгүнкү маршрут' },
  daily_goal_label: { ru: 'Дневной родник', 'ru-ky': 'Күндүк булак · Цель дня', ky: 'Күндүк булак' },
  week_rhythm: { ru: 'Ритм 7 дней', 'ru-ky': 'Жумалык ыргак · 7 дней', ky: 'Жумалык ыргак' },
  milestones_title: { ru: 'Достижения и вехи', 'ru-ky': 'Белгилер · Достижения', ky: 'Белгилер' },
  practice_title: { ru: 'Все разделы практики', 'ru-ky': 'Машыгуу бөлүмдөрү', ky: 'Күндүк машыгуу' },
  recommended_decks: { ru: 'Подборки для твоего пути', 'ru-ky': 'Сенин багытыңа ылайык топтомдор', ky: 'Сунушталган топтомдор' },
  all_decks: { ru: 'Все 17 подборок словаря', 'ru-ky': 'Бардык сөздүк топтомдору', ky: 'Бардык сөздүк топтомдору' },
  add_word_btn: { ru: '+ Добавить своё слово', 'ru-ky': '+ Жеке сөз кошуу', ky: '+ Жеке сөз кошуу' },
  switch_track_btn: { ru: 'Сменить маршрут', 'ru-ky': 'Багытты өзгөртүү · Сменить', ky: 'Багытты өзгөртүү' },
  mastered_suffix: { ru: 'слов закреплено', 'ru-ky': 'сөз өздөштүрүлдү', ky: 'сөз өздөштүрүлдү' },

  row_cards_title: { ru: 'Повторение карточек', 'ru-ky': 'Сөздүк кайталоо · Карточки', ky: 'Сөздүк кайталоо' },
  row_cards_sub: { ru: 'Интервальное повторение и проверка правописания', 'ru-ky': 'Аралыктуу кайталоо (SM-2) и проверка письмом', ky: 'Аралыктуу кайталоо жана жазып текшерүү' },
  row_pure_title: { ru: 'Калька → Чистый кыргызский', 'ru-ky': 'Калка → Таза кыргызча', ky: 'Калка → Таза кыргызча' },
  row_pure_sub: { ru: 'Замена привычных русских слов на точные кыргызские', 'ru-ky': 'Орусча сөздөрдүн ордуна таза кыргызчасын табуу', ky: 'Орусча сөздөрдүн ордуна күнүмдүк таза кыргызчасын табуу' },
  row_grammar_title: { ru: 'Падежи, гармония и склонятор', 'ru-ky': 'Жөндөмөлөр жана үндөштүк · Падежи', ky: 'Жөндөмөлөр жана үндөштүк' },
  row_grammar_sub: { ru: '6 падежей, послелоги, глаголы и живой склонятор слов', 'ru-ky': '6 жөндөмө, жандоочтор, этиштер и живой склонятор', ky: '6 жөндөмө, жандоочтор, этиштер жана жөндөмө курагыч' },
  row_ortho_title: { ru: 'Правописание и речь без калек', 'ru-ky': 'Туура жаз жана Калькасыз тил', ky: 'Туура жаз жана Калькасыз тил' },
  row_ortho_sub: { ru: 'Орфография 2019 и живые кыргызские фразы (@tilimpoz)', 'ru-ky': 'Орфография 2019 и речь без калек (@tilimpoz)', ky: '2019-жылкы орфография жана калькасыз сүйлөө (@tilimpoz)' },
  row_reading_title: { ru: 'Чтение и пропуски (Cloze)', 'ru-ky': 'Окуу жана боштуктар · Чтение', ky: 'Окуу жана боштуктар' },
  row_reading_sub: { ru: 'Аутентичные тексты с мгновенным переводом слов', 'ru-ky': 'Түшүндүрмөлүү кыргызча тексттер (клик по слову = перевод)', ky: 'Түшүндүрмөлүү кыргызча тексттер' },
  row_journal_title: { ru: 'Дневник и голосовая практика', 'ru-ky': 'Күндөлүк жана үн машыгуусу · Дневник', ky: 'Күндөлүк жана үн машыгуусу' },
  row_journal_sub: { ru: 'Свободное письмо с подсказками и запись голоса', 'ru-ky': 'Кыргызча эркин жазуу и запись своего голоса', ky: 'Кыргызча эркин жазуу жана сүйлөп угуу' },

  lexicon_title: { ru: 'Словарь · Сөздүк', 'ru-ky': 'Сөздүк · Словарь', ky: 'Сөздүк' },
  tab_cards: { ru: 'Карточки', 'ru-ky': 'Карточкалар', ky: 'Карточкалар' },
  tab_list: { ru: 'Поиск', 'ru-ky': 'Тизме', ky: 'Тизме' },
  tab_pure: { ru: 'Таза сөз', 'ru-ky': 'Таза сөз', ky: 'Таза сөз' },

  grammar_title: { ru: 'Грамматика и Падежи', 'ru-ky': 'Жөндөмө жана Грамматика', ky: 'Жөндөмө жана Грамматика' },
  grammar_tab_drills: { ru: 'Тренажёр', 'ru-ky': 'Көнүгүүлөр', ky: 'Көнүгүүлөр' },
  grammar_tab_decliner: { ru: 'Склонятор', 'ru-ky': 'Жөндөмө курагыч', ky: 'Жөндөмө курагыч' },
  filter_all: { ru: 'Все', 'ru-ky': 'Бардыгы', ky: 'Бардыгы' },
  filter_cases: { ru: 'Падежи', 'ru-ky': 'Жөндөмөлөр', ky: 'Жөндөмөлөр' },
  filter_verbs: { ru: 'Глагол / Притяж.', 'ru-ky': 'Этиш / Таандык', ky: 'Этиш / Таандык' },
  filter_post: { ru: 'Послелоги / Союзы', 'ru-ky': 'Жандооч / Байламта', ky: 'Жандооч / Байламта' },
  filter_ortho: { ru: 'Туура жаз (орфогр.)', 'ru-ky': 'Туура жаз', ky: 'Туура жаз' },
  filter_calque: { ru: 'Без калек', 'ru-ky': 'Калькасыз тил', ky: 'Калькасыз тил' },

  reading_title: { ru: 'Чтение · Окуу', 'ru-ky': 'Окуу · Чтение', ky: 'Окуу' },
  journal_title: { ru: 'Дневник · Жазуу', 'ru-ky': 'Жазуу · Дневник', ky: 'Жазуу' },
  backup_note: { ru: 'Весь прогресс хранится локально на устройстве', 'ru-ky': 'Бардык прогресс жергиликтүү сакталат · Локально', ky: 'Бардык прогресс жергиликтүү сакталат' },
  backup_export: { ru: 'Экспорт (JSON)', 'ru-ky': 'Көчүрмө сактоо (JSON)', ky: 'Көчүрмө сактоо (JSON)' },
  backup_import: { ru: 'Импорт', 'ru-ky': 'Жүктөө', ky: 'Жүктөө' },
};

export function t(key, uiLang = 'ru-ky') {
  const entry = UI_STRINGS[key];
  if (!entry) return key;
  return entry[uiLang] || entry['ru-ky'] || entry.ky || key;
}

export function isRuPrimary(uiLang) {
  return uiLang === 'ru';
}

export function pickText(uiLang, ru, ky) {
  if (uiLang === 'ru') return ru || ky || '';
  if (uiLang === 'ky') return ky || ru || '';
  return ky && ru && ky !== ru ? `${ky} · ${ru}` : ky || ru || '';
}
