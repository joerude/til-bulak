import {
  DECKS,
  FLASHCARDS,
  CASE_CHEATSHEET,
  GRAMMAR_DRILLS,
  READINGS,
  JOURNAL_PROMPTS,
} from './data/kyrgyz-content.js';
import { store } from './js/store.js';
import { authSync } from './js/auth-sync.js';
import { getCloudConfig, saveCloudConfigOverride } from './js/cloud-config.js';
import {
  KYRGYZ_KB_ROWS,
  SPECIAL_KYRGYZ_LETTERS,
  applySpecialShortcuts,
  transliterateToKyrgyz,
  insertAtCursor,
  normalizeKyrgyzAnswer,
} from './js/kyrgyz-input.js';
import { declineKyrgyzNoun } from './js/kyrgyz-grammar.js';
import {
  TRACKS,
  getTrack,
  getRankProgress,
  evaluateMilestones,
  t,
  pickText,
} from './js/tracks.js';

const KYRGYZ_MONTHS = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];

const DECLINER_SAMPLES = ['Бишкек', 'үй', 'жумуш', 'китеп', 'суу', 'жүрөк', 'көл', 'булак', 'тоо', 'көчө'];

const ui = {
  view: 'home',
  showOnboarding: false,
  showAllDecks: false,
  showAllMilestones: false,
  authMode: 'login', // 'login' | 'register'
  authError: '',
  authBusy: false,
  showCloudSetup: false,
  lastFocusedInput: null,
  modalOpener: null,

  // Lexicon / Flashcards
  lexiconTab: 'cards', // 'cards' | 'search' | 'pure'
  selectedDeck: 'due',
  cardIndex: 0,
  cardFlipped: false,
  typingMode: false,
  typingResult: null,
  sessionQueue: [],
  searchQuery: '',
  expandedCardId: null,
  pureQuizIndex: 0,
  pureQuizSelected: null,
  pureQuizOptions: [],
  pureScore: { attempted: 0, correct: 0 },

  // Grammar
  grammarTab: 'drills', // 'drills' | 'decliner'
  grammarFilter: 'all',
  grammarIndex: 0,
  grammarSelected: null,
  grammarTypeMode: false,
  grammarTypedResult: null,
  showCheatsheet: false,
  grammarOrder: [],
  declinerWord: 'Бишкек',

  // Reading
  readingId: READINGS[0].id,
  clozeMode: false,
  selectedGlossKey: null,
  readingAnswers: {},

  // Journal
  promptIndex: 0,
  journalDraft: '',
  showKeyboard: false,
  recorder: null,
  recordingChunks: [],
  isRecording: false,
  recordedAudioUrl: null,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAllCards() {
  return [...(store.state.customCards || []), ...FLASHCARDS];
}

function getDueCount() {
  return getAllCards().filter((c) => store.isCardDue(c.id)).length;
}

function haptic(ms = 10) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // ignore unsupported environments
  }
}

function applyTheme() {
  const pref = store.state.settings?.theme || 'auto';
  const root = document.documentElement;
  if (pref === 'light' || pref === 'dark') {
    root.setAttribute('data-theme', pref);
  } else {
    root.removeAttribute('data-theme');
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effectiveDark = pref === 'dark' || (pref === 'auto' && prefersDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effectiveDark ? '#141312' : '#FAF7F2');
  }
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    const active = btn.dataset.themeChoice === pref;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function getFocusableIn(container) {
  return [...container.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter(
    (el) => !el.hidden && el.offsetParent !== null
  );
}

function trapModalTab(e, modalEl) {
  if (e.key !== 'Tab' || !modalEl || modalEl.hidden) return;
  const items = getFocusableIn(modalEl);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  container.innerHTML = '';
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 2200);
}

function formatKyrgyzDate() {
  const d = new Date();
  return `${d.getDate()}-${KYRGYZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

function getUiLang() {
  return store.getUiLang();
}

function getTimeGreeting() {
  const lang = getUiLang();
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return t('greeting_morning', lang);
  if (h >= 12 && h < 18) return t('greeting_day', lang);
  return t('greeting_evening', lang);
}

function getMilestoneContext() {
  const allCards = getAllCards();
  const masteredCount = allCards.filter((c) => store.isCardMastered(c.id)).length;
  const today = store.getTodayActions();
  const dailyGoal = store.getDailyGoal();
  const streak = store.getEffectiveStreak();
  return {
    masteredCount,
    todayTotal: today.total,
    dailyGoal,
    effectiveStreak: streak.days,
    shielded: streak.shielded,
  };
}

function runWithProgressFeedback(actionFn) {
  const uiLang = getUiLang();
  const prevDrops = store.state.drops || 0;
  const prevRank = getRankProgress(prevDrops).current.id;
  const prevToday = store.getTodayActions().total;
  const goal = store.getDailyGoal();

  actionFn();

  const nextDrops = store.state.drops || 0;
  const nextRankInfo = getRankProgress(nextDrops);
  const nextToday = store.getTodayActions().total;
  const milestones = evaluateMilestones(store.state, getMilestoneContext());
  const doneIds = milestones.filter((m) => m.done).map((m) => m.id);
  const newlyUnlocked = store.recordUnlockedMilestones(doneIds);

  if (nextRankInfo.current.id !== prevRank) {
    haptic(20);
    const rankLabel = pickText(uiLang, `${nextRankInfo.current.ky} (${nextRankInfo.current.ru})`, nextRankInfo.current.ky);
    showToast(uiLang === 'ky' ? `Жаңы тепкич: ${rankLabel}` : `Новая ступень: ${rankLabel}`);
  } else if (prevToday < goal && nextToday >= goal) {
    haptic(18);
    showToast(
      uiLang === 'ky'
        ? `Күндүк булак толду (${nextToday}/${goal})`
        : `Дневной родник наполнен (${nextToday}/${goal})`
    );
  } else if (newlyUnlocked.length > 0) {
    haptic(15);
    const m = milestones.find((x) => x.id === newlyUnlocked[0]);
    if (m) {
      const title = pickText(uiLang, m.titleRu, m.titleKy);
      showToast(uiLang === 'ky' ? `Белги ачылды: ${title}` : `Веха открыта: ${title}`);
    }
  } else if (nextDrops > prevDrops) {
    haptic(8);
  }
}

function getWordOfTheDay() {
  const dayNum = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  const vocab = FLASHCARDS.filter((c) => c.deck !== 'proverbs');
  return vocab[dayNum % vocab.length];
}

function getProverbOfTheDay() {
  const proverbs = FLASHCARDS.filter((c) => c.deck === 'proverbs');
  const dayNum = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return proverbs[dayNum % proverbs.length];
}

function buildFlashcardQueue(deckFilter) {
  const all = getAllCards();
  let list;
  if (deckFilter === 'due') list = all.filter((c) => store.isCardDue(c.id));
  else if (deckFilter === 'all') list = [...all];
  else if (deckFilter === 'custom') list = [...(store.state.customCards || [])];
  else list = all.filter((c) => c.deck === deckFilter);

  list.sort((a, b) => Number(store.isCardDue(b.id)) - Number(store.isCardDue(a.id)));
  return list;
}

function resetFlashcardQueue(deckFilter = ui.selectedDeck) {
  ui.selectedDeck = deckFilter;
  ui.sessionQueue = buildFlashcardQueue(deckFilter);
  ui.cardIndex = 0;
  ui.cardFlipped = false;
  ui.typingResult = null;
}

function getRefLang() {
  return store.state.settings?.refLang || 'both';
}

function refHtml(ru, en, { inline = false } = {}) {
  const lang = getRefLang();
  const hasRu = Boolean(ru && ru.trim());
  const hasEn = Boolean(en && en.trim());
  if (!hasRu && !hasEn) return '';
  if (lang === 'ru') return escapeHtml(hasRu ? ru : en);
  if (lang === 'en') return escapeHtml(hasEn ? en : ru);
  if (hasRu && hasEn && ru.trim() !== en.trim()) {
    return inline
      ? `${escapeHtml(ru)} <span style="color:var(--color-muted);">· ${escapeHtml(en)}</span>`
      : `${escapeHtml(ru)}<span class="ref-secondary">${escapeHtml(en)}</span>`;
  }
  return escapeHtml(hasRu ? ru : en);
}

function refText(ru, en) {
  const lang = getRefLang();
  if (lang === 'ru') return ru || en || '';
  if (lang === 'en') return en || ru || '';
  if (ru && en && ru !== en) return `${ru} · ${en}`;
  return ru || en || '';
}

function getLoanwordCards() {
  return FLASHCARDS.filter((c) => Boolean(c.loanword));
}

function preparePureQuizOptions() {
  const pool = getLoanwordCards();
  if (pool.length === 0) {
    ui.pureQuizOptions = [];
    return;
  }
  const current = pool[ui.pureQuizIndex % pool.length];
  const distractors = pool
    .filter((c) => c.id !== current.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map((c) => c.kyrgyz);
  ui.pureQuizOptions = [current.kyrgyz, ...distractors].sort(() => Math.random() - 0.5);
  ui.pureQuizSelected = null;
}

function buildGrammarOrder(filter = ui.grammarFilter) {
  let drills = [...GRAMMAR_DRILLS];
  if (filter === 'cases') {
    drills = drills.filter(
      (d) => !['Этиш', 'Таандык', 'Жандооч', 'Байламта', 'Туура жаз', 'Калькасыз тил'].includes(d.category)
    );
  } else if (filter === 'verbs') {
    drills = drills.filter((d) => ['Этиш', 'Таандык'].includes(d.category));
  } else if (filter === 'postpositions') {
    drills = drills.filter((d) => ['Жандооч', 'Байламта'].includes(d.category));
  } else if (filter === 'orthography') {
    drills = drills.filter((d) => d.category === 'Туура жаз');
  } else if (filter === 'calquefree') {
    drills = drills.filter((d) => d.category === 'Калькасыз тил');
  }
  ui.grammarOrder = drills;
  ui.grammarIndex = 0;
  ui.grammarSelected = null;
  ui.grammarTypedResult = null;
}

function renderInlineLetters() {
  return `
    <span class="inline-letters" aria-label="Кыргызские буквы">
      <button type="button" class="letter-btn" data-char="ө" data-upper="Ө">ө</button>
      <button type="button" class="letter-btn" data-char="ү" data-upper="Ү">ү</button>
      <button type="button" class="letter-btn" data-char="ң" data-upper="Ң">ң</button>
    </span>
  `;
}

function launchPlanStep(stepIdx) {
  const track = getTrack(store.state.profile?.track || 'heritage');
  const step = track.planSteps[stepIdx];
  if (!step?.action) return;
  const a = step.action;
  ui.view = a.view;
  if (a.lexiconTab) {
    ui.lexiconTab = a.lexiconTab;
    if (a.lexiconTab === 'pure') preparePureQuizOptions();
  }
  if (a.deck) {
    resetFlashcardQueue(a.deck);
  }
  if (a.grammarFilter) {
    ui.grammarTab = 'drills';
    ui.grammarFilter = a.grammarFilter;
    buildGrammarOrder(a.grammarFilter);
  }
  if (a.readingId) {
    ui.readingId = a.readingId;
    ui.clozeMode = false;
  }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function getNextIncompletePlanStepIndex() {
  const track = getTrack(store.state.profile?.track || 'heritage');
  const today = store.getTodayActions();
  for (let i = 0; i < track.planSteps.length; i += 1) {
    const step = track.planSteps[i];
    const doneVal =
      step.id === 'cards'
        ? today.cards
        : step.id === 'drills'
          ? today.drills
          : step.id === 'pure'
            ? today.pure
            : step.id === 'reading'
              ? today.readings
              : today.journal;
    if (doneVal < step.target) return i;
  }
  return 0;
}

function updateTopbar() {
  const uiLang = getUiLang();
  const due = getDueCount();
  const countEl = document.getElementById('nav-due-count');
  if (countEl) {
    countEl.textContent = due > 0 ? String(due) : '';
  }

  const labelMap = {
    'nav-label-home': 'nav_home',
    'nav-label-flashcards': 'nav_lexicon',
    'nav-label-grammar': 'nav_grammar',
    'nav-label-reading': 'nav_reading',
    'nav-label-journal': 'nav_journal',
  };
  Object.entries(labelMap).forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key, uiLang);
  });

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const isActive = btn.dataset.view === ui.view;
    btn.classList.toggle('active', isActive);
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  applyTheme();

  const lang = getRefLang();
  document.querySelectorAll('.ref-lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.refLang === lang);
  });
  document.querySelectorAll('[data-ui-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.uiLang === uiLang);
  });

  const hasTrack = Boolean(store.state.profile?.track);
  const showChrome = hasTrack && !ui.showOnboarding;
  const pillBtn = document.getElementById('progress-pill-btn');
  const ambientTrack = document.getElementById('ambient-goal-track');
  const ambientFill = document.getElementById('ambient-goal-fill');

  if (pillBtn) pillBtn.hidden = !showChrome;
  if (ambientTrack) ambientTrack.hidden = !showChrome;

  if (showChrome) {
    const today = store.getTodayActions();
    const goal = store.getDailyGoal();
    const ratio = Math.min(1, today.total / Math.max(1, goal));
    const rank = getRankProgress(store.state.drops || 0);

    const pillRank = document.getElementById('pill-rank');
    const pillGoal = document.getElementById('pill-goal');
    if (pillRank) pillRank.textContent = rank.current.ky;
    if (pillGoal) pillGoal.textContent = `${today.total}/${goal}`;

    if (ambientFill) {
      ambientFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      ambientFill.classList.toggle('is-complete', today.total >= goal);
    }
  }

  const progressModal = document.getElementById('progress-modal');
  if (progressModal && !progressModal.hidden) {
    renderProgressSheet();
  }
}

function renderProgressSheet() {
  const uiLang = getUiLang();
  const track = getTrack(store.state.profile?.track || 'heritage');
  const ctx = getMilestoneContext();
  const today = store.getTodayActions();
  const goal = ctx.dailyGoal;
  const dailyRatio = Math.min(1, today.total / Math.max(1, goal));
  const drops = store.state.drops || 0;
  const rank = getRankProgress(drops);
  const week = store.getWeekRhythm();
  const milestones = evaluateMilestones(store.state, ctx);
  const unlockedCount = milestones.filter((m) => m.done).length;

  // Update static modal setting labels
  const setTxt = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setTxt('progress-modal-title', t('progress_sheet_title', uiLang));
  setTxt('setting-theme-label', t('setting_theme_label', uiLang));
  setTxt('setting-theme-sub', t('setting_theme_sub', uiLang));
  setTxt('theme-btn-auto', t('theme_auto', uiLang));
  setTxt('theme-btn-light', t('theme_light', uiLang));
  setTxt('theme-btn-dark', t('theme_dark', uiLang));
  setTxt('setting-uilang-label', t('setting_uilang_label', uiLang));
  setTxt('setting-uilang-sub', t('setting_uilang_sub', uiLang));
  setTxt('setting-reflang-label', t('setting_reflang_label', uiLang));
  setTxt('setting-reflang-sub', t('setting_reflang_sub', uiLang));
  setTxt('setting-track-label', t('setting_track_label', uiLang));
  setTxt('setting-track-current', uiLang === 'ky' ? track.badgeKy : track.badgeRu);
  setTxt('sheet-switch-track-btn', t('switch_track_btn', uiLang));
  setTxt('setting-backup-label', t('setting_backup_label', uiLang));
  setTxt('setting-backup-sub', t('setting_backup_sub', uiLang));
  setTxt('export-backup-btn', t('backup_export', uiLang));
  setTxt('import-backup-label', t('backup_import', uiLang));

  const rankTitle = uiLang === 'ky' ? rank.current.ky : `${rank.current.ky} — ${rank.current.ru}`;
  const rankDesc = uiLang === 'ky' ? rank.current.descKy : rank.current.descRu;
  const nextRankHint = rank.next
    ? uiLang === 'ky'
      ? `Кийинки тепкич («${rank.next.ky}»): дагы ${rank.remaining} тамчы`
      : `До ступени «${rank.next.ky} (${rank.next.ru})»: ещё ${rank.remaining} кап.`
    : uiLang === 'ky'
      ? 'Жогорку тепкичке жеттиңиз'
      : 'Достигнута высшая ступень';

  const streakLabel =
    ctx.effectiveStreak > 0
      ? uiLang === 'ky'
        ? `${ctx.effectiveStreak} күн катар${ctx.shielded ? ' (1 күн коргоо)' : ''}`
        : `${ctx.effectiveStreak} дн. подряд${ctx.shielded ? ' (1 день защиты)' : ''}`
      : uiLang === 'ky'
        ? 'Бүгүн баштаңыз'
        : 'Начните сегодня';

  const rhythmHtml = week
    .map((day) => {
      const lbl = uiLang === 'ky' ? day.labelKy : day.labelRu;
      const scaleY = day.count === 0 ? 0.08 : Math.max(0.22, day.ratio);
      return `
        <div class="rhythm-col ${day.isToday ? 'is-today' : ''}" title="${day.key}: ${day.count}/${goal}">
          <div class="rhythm-bar-box">
            <div class="rhythm-bar-fill ${day.count > 0 ? 'has-activity' : ''} ${day.goalHit ? 'is-complete' : ''}" style="transform: scaleY(${scaleY.toFixed(3)});"></div>
          </div>
          <span class="rhythm-day">${escapeHtml(lbl)}</span>
        </div>
      `;
    })
    .join('');

  // Show unlocked + next 2 closest goals by default to avoid a wall of 8 cards
  const unlocked = milestones.filter((m) => m.done);
  const pending = milestones.filter((m) => !m.done).sort((a, b) => b.current / b.target - a.current / a.target);
  const visibleMilestones = ui.showAllMilestones ? milestones : [...unlocked, ...pending.slice(0, 2)];

  const milestonesHtml = visibleMilestones
    .map((m) => {
      const title = uiLang === 'ky' ? m.titleKy : m.titleRu;
      const desc = uiLang === 'ky' ? m.descKy : m.descRu;
      return `
        <div class="milestone-tile ${m.done ? 'is-unlocked' : ''}">
          <div class="milestone-head">
            <span class="milestone-title">${escapeHtml(title)}</span>
            <span class="milestone-status num">${m.done ? '✓' : `${m.current}/${m.target}`}</span>
          </div>
          <div class="milestone-desc">${escapeHtml(desc)}</div>
        </div>
      `;
    })
    .join('');

  const body = document.getElementById('progress-sheet-body');
  if (!body) return;
  body.innerHTML = `
    <div class="sheet-progress-grid">
      <div class="progress-block">
        <div class="kicker">${uiLang === 'ky' ? `Тепкич ${rank.index + 1}/${rank.totalRanks}` : `Ступень ${rank.index + 1} из ${rank.totalRanks}`}</div>
        <div class="rank-headline">
          <span class="rank-name">${escapeHtml(rankTitle)}</span>
          <span class="rank-drops num">${drops} ${uiLang === 'ky' ? 'тамчы' : 'кап.'}</span>
        </div>
        <div class="rank-desc">${escapeHtml(rankDesc)}</div>
        <div class="meter-track" style="margin-top:12px;">
          <div class="meter-fill ${!rank.next ? 'is-complete' : ''}" style="transform: scaleX(${rank.ratio.toFixed(3)});"></div>
        </div>
        <div class="progress-meta-row"><span>${escapeHtml(nextRankHint)}</span></div>
      </div>

      <div class="progress-block">
        <div class="progress-head-inline">
          <span class="kicker">${escapeHtml(t('daily_goal_label', uiLang))}</span>
          <span class="num daily-goal-count">${today.total} / ${goal}</span>
        </div>
        <div class="meter-track" style="margin-top:8px;">
          <div class="meter-fill ${today.total >= goal ? 'is-complete' : ''}" style="transform: scaleX(${dailyRatio.toFixed(3)});"></div>
        </div>
        <div class="progress-meta-row">
          <span>${escapeHtml(streakLabel)}</span>
          <span>${escapeHtml(t('week_rhythm', uiLang))}</span>
        </div>
        <div class="rhythm-grid">${rhythmHtml}</div>
      </div>
    </div>

    <div class="sheet-section-head">
      <span class="kicker">${escapeHtml(t('milestones_title', uiLang))} · ${unlockedCount}/${milestones.length}</span>
      ${
        milestones.length > visibleMilestones.length || ui.showAllMilestones
          ? `<button type="button" class="text-link" id="toggle-all-milestones-btn">${
              ui.showAllMilestones
                ? uiLang === 'ky'
                  ? 'Жыйноо'
                  : 'Свернуть'
                : uiLang === 'ky'
                  ? `Бардыгын көрүү (${milestones.length})`
                  : `Показать все (${milestones.length})`
            }</button>`
          : ''
      }
    </div>
    <div class="milestone-grid">${milestonesHtml}</div>
  `;

  document.getElementById('toggle-all-milestones-btn')?.addEventListener('click', () => {
    ui.showAllMilestones = !ui.showAllMilestones;
    renderProgressSheet();
  });

  renderAccountSection();
}

function renderAccountSection() {
  const container = document.getElementById('account-section');
  if (!container) return;
  const uiLang = getUiLang();
  const snap = authSync.getSnapshot();
  const cfg = getCloudConfig();

  const statusTextMap = {
    idle: uiLang === 'ky' ? 'Жергиликтүү сакталууда' : 'Сохранено локально',
    syncing: uiLang === 'ky' ? 'Шайкештештирилүүдө…' : 'Синхронизация…',
    synced: uiLang === 'ky' ? 'Булут менен шайкеш' : 'Синхронизировано',
    offline: uiLang === 'ky' ? 'Офлайн — тармак күтүлүүдө' : 'Офлайн — ждёт сети',
    error: uiLang === 'ky' ? 'Шайкештирүү катасы' : 'Ошибка синхронизации',
  };

  if (snap.user) {
    const providerLabel = snap.provider === 'supabase' ? 'Supabase Cloud' : uiLang === 'ky' ? 'Жергиликтүү аккаунт' : 'Локальный аккаунт';
    container.innerHTML = `
      <div class="account-card">
        <div class="account-head">
          <div>
            <div class="kicker">${escapeHtml(uiLang === 'ky' ? 'Аккаунт жана шайкештирүү' : 'Аккаунт и синхронизация')}</div>
            <div class="account-email">${escapeHtml(snap.user.email)}</div>
            <div class="setting-sub">${escapeHtml(providerLabel)} · ${escapeHtml(statusTextMap[snap.syncStatus] || statusTextMap.idle)}</div>
          </div>
          <div class="account-actions">
            <button type="button" class="btn btn-outline btn-sm" id="sync-now-btn" ${ui.authBusy ? 'disabled' : ''}>
              ${uiLang === 'ky' ? 'Шайкештирүү' : 'Синхронизировать'}
            </button>
            <button type="button" class="btn btn-quiet btn-sm" id="auth-signout-btn" ${ui.authBusy ? 'disabled' : ''}>
              ${uiLang === 'ky' ? 'Чыгуу' : 'Выйти'}
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('sync-now-btn')?.addEventListener('click', async () => {
      ui.authBusy = true;
      renderAccountSection();
      try {
        await store.syncWithCloud();
        haptic(10);
        showToast(uiLang === 'ky' ? 'Прогресс шайкештештирилди' : 'Прогресс синхронизирован');
        render();
      } catch {
        showToast(uiLang === 'ky' ? 'Шайкештирүү ишке ашкан жок' : 'Не удалось синхронизировать');
      } finally {
        ui.authBusy = false;
        renderAccountSection();
      }
    });

    document.getElementById('auth-signout-btn')?.addEventListener('click', async () => {
      await authSync.signOut();
      showToast(uiLang === 'ky' ? 'Аккаунттан чыктыңыз' : 'Вы вышли из аккаунта');
      renderAccountSection();
    });
    return;
  }

  const canAuth = snap.provider === 'supabase' || snap.provider === 'local';
  const authFormHtml = canAuth
    ? `
      <div class="account-tabs-row">
        <div class="segmented segmented-compact" role="group" aria-label="Режим входа">
          <button type="button" class="${ui.authMode === 'login' ? 'active' : ''}" data-auth-mode="login">${uiLang === 'ky' ? 'Кирүү' : 'Вход'}</button>
          <button type="button" class="${ui.authMode === 'register' ? 'active' : ''}" data-auth-mode="register">${uiLang === 'ky' ? 'Катталуу' : 'Регистрация'}</button>
        </div>
        <span class="setting-sub">${snap.provider === 'supabase' ? 'Supabase Cloud' : uiLang === 'ky' ? 'Жергиликтүү сервер' : 'Локальный сервер'}</span>
      </div>

      <form id="auth-form" class="account-form" novalidate>
        <div class="account-fields">
          <label>
            <span class="setting-sub">Email</span>
            <input type="email" name="email" autocomplete="email" required placeholder="you@example.com" />
          </label>
          <label>
            <span class="setting-sub">${uiLang === 'ky' ? 'Сырсөз (кеминде 6 белги)' : 'Пароль (минимум 6 символов)'}</span>
            <input type="password" name="password" autocomplete="${ui.authMode === 'register' ? 'new-password' : 'current-password'}" minlength="6" required placeholder="••••••" />
          </label>
        </div>
        ${ui.authError ? `<div class="field-error" role="alert">${escapeHtml(ui.authError)}</div>` : ''}
        <div class="account-form-foot">
          <button type="submit" class="btn btn-ink btn-sm" ${ui.authBusy ? 'disabled' : ''}>
            ${
              ui.authBusy
                ? uiLang === 'ky'
                  ? 'Күтө туруңуз…'
                  : 'Подождите…'
                : ui.authMode === 'register'
                  ? uiLang === 'ky'
                    ? 'Аккаунт түзүү'
                    : 'Создать аккаунт'
                  : uiLang === 'ky'
                    ? 'Кирүү'
                    : 'Войти'
            }
          </button>
          ${
            snap.provider === 'supabase' && ui.authMode === 'login'
              ? `<button type="button" class="text-link" id="auth-reset-btn">${uiLang === 'ky' ? 'Сырсөздү унуттуңузбу?' : 'Забыли пароль?'}</button>`
              : ''
          }
        </div>
      </form>
    `
    : `
      <p class="setting-sub" style="margin-top:6px; line-height:1.5;">
        ${
          uiLang === 'ky'
            ? 'Азыр офлайн-режимдесиз — бардык прогресс түзмөктө сакталат. iPhone, Android жана ПК ортосунда булут аркылуу шайкештирүү үчүн Supabase туташтырыңыз.'
            : 'Сейчас вы в гостевом офлайн-режиме — весь прогресс сохраняется на этом устройстве. Для входа по email и синхронизации между iPhone, Android и ПК подключите бесплатный Supabase.'
        }
      </p>
    `;

  const cloudSetupHtml = ui.showCloudSetup
    ? `
      <form id="cloud-config-form" class="account-form" style="margin-top:12px;">
        <div class="account-fields">
          <label>
            <span class="setting-sub">Supabase Project URL</span>
            <input type="url" name="supabaseUrl" value="${escapeHtml(cfg.supabaseUrl)}" placeholder="https://xxxx.supabase.co" />
          </label>
          <label>
            <span class="setting-sub">Supabase Anon Key</span>
            <input type="text" name="supabaseAnonKey" value="${escapeHtml(cfg.supabaseAnonKey)}" placeholder="eyJ…" />
          </label>
        </div>
        <div class="account-form-foot">
          <button type="submit" class="btn btn-outline btn-sm">${uiLang === 'ky' ? 'Сактоо' : 'Сохранить ключи'}</button>
          <button type="button" class="text-link" id="toggle-cloud-setup-btn">${uiLang === 'ky' ? 'Жабуу' : 'Скрыть'}</button>
        </div>
      </form>
    `
    : `
      <div style="margin-top:10px;">
        <button type="button" class="text-link" id="toggle-cloud-setup-btn">
          ${cfg.configured ? (uiLang === 'ky' ? 'Supabase жөндөөлөрү' : 'Настройки Supabase') : uiLang === 'ky' ? 'Supabase булутун туташтыруу' : 'Подключить Supabase (облачная синхронизация)'}
        </button>
      </div>
    `;

  container.innerHTML = `
    <div class="account-card">
      <div class="kicker">${escapeHtml(uiLang === 'ky' ? 'Аккаунт жана шайкештирүү' : 'Аккаунт и синхронизация')}</div>
      ${authFormHtml}
      ${cloudSetupHtml}
    </div>
  `;

  container.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.authMode = btn.dataset.authMode;
      ui.authError = '';
      renderAccountSection();
    });
  });

  document.getElementById('toggle-cloud-setup-btn')?.addEventListener('click', () => {
    ui.showCloudSetup = !ui.showCloudSetup;
    renderAccountSection();
  });

  document.getElementById('cloud-config-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    saveCloudConfigOverride(fd.get('supabaseUrl'), fd.get('supabaseAnonKey'));
    ui.showCloudSetup = false;
    ui.authError = '';
    await authSync.init();
    showToast(uiLang === 'ky' ? 'Supabase жөндөлдү' : 'Настройки Supabase сохранены');
    renderAccountSection();
  });

  document.getElementById('auth-reset-btn')?.addEventListener('click', async () => {
    const emailInput = container.querySelector('#auth-form input[name="email"]');
    const email = String(emailInput?.value || '').trim();
    if (!email || !email.includes('@')) {
      ui.authError = uiLang === 'ky' ? 'Адегенде email жазыңыз' : 'Сначала введите ваш email';
      renderAccountSection();
      return;
    }
    try {
      await authSync.resetPassword(email);
      ui.authError = '';
      showToast(uiLang === 'ky' ? 'Сырсөздү калыбына келтирүү каты жөнөтүлдү' : 'Письмо для сброса пароля отправлено');
      renderAccountSection();
    } catch (err) {
      ui.authError = err.message;
      renderAccountSection();
    }
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    if (!email || !email.includes('@')) {
      ui.authError = uiLang === 'ky' ? 'Туура email жазыңыз' : 'Введите корректный email';
      renderAccountSection();
      return;
    }
    if (password.length < 6) {
      ui.authError = uiLang === 'ky' ? 'Сырсөз кеминде 6 белгиден турушу керек' : 'Пароль должен быть не короче 6 символов';
      renderAccountSection();
      return;
    }

    ui.authBusy = true;
    ui.authError = '';
    renderAccountSection();
    try {
      if (ui.authMode === 'register') {
        const res = await authSync.signUp(email, password);
        if (res.needsEmailConfirm) {
          showToast(uiLang === 'ky' ? 'Email дарегиңизди тастыктаңыз' : 'Подтвердите email по ссылке из письма');
        } else {
          await store.syncWithCloud();
          haptic(15);
          showToast(uiLang === 'ky' ? 'Аккаунт түзүлдү жана прогресс сакталды' : 'Аккаунт создан, прогресс синхронизирован');
        }
      } else {
        await authSync.signIn(email, password);
        await store.syncWithCloud();
        haptic(15);
        showToast(uiLang === 'ky' ? 'Кош келиңиз! Прогресс жүктөлдү' : 'Вход выполнен, прогресс объединён');
      }
      render();
    } catch (err) {
      ui.authError = err.message || 'Ошибка входа';
    } finally {
      ui.authBusy = false;
      renderAccountSection();
    }
  });
}

function openProgressModal() {
  const modal = document.getElementById('progress-modal');
  if (!modal) return;
  ui.modalOpener = document.activeElement;
  modal.hidden = false;
  renderProgressSheet();
  document.getElementById('close-progress-modal-btn')?.focus();
}

function closeProgressModal() {
  const modal = document.getElementById('progress-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (ui.modalOpener && document.body.contains(ui.modalOpener)) {
    ui.modalOpener.focus();
  }
  ui.modalOpener = null;
}

// === ENTRY GATE: 3-PATH ONBOARDING SELECTOR ===
function renderOnboarding() {
  const currentTrackId = store.state.profile?.track || null;

  const cardsHtml = TRACKS.map((tr) => {
    const isCurrent = tr.id === currentTrackId;
    return `
      <button type="button" class="track-card ${isCurrent ? 'is-current' : ''}" data-select-track="${tr.id}">
        <div class="track-card-top">
          <span class="kicker">${escapeHtml(tr.kicker)}</span>
          <span class="track-goal-tag num">${tr.dailyGoal} шагов / день</span>
        </div>
        <h2 class="track-card-title">${escapeHtml(tr.titleRu)}</h2>
        <div class="track-card-ky">${escapeHtml(tr.titleKy)}</div>
        <p class="track-card-desc">${escapeHtml(tr.subtitleRu)}</p>
        <div class="track-card-foot">
          <span>${escapeHtml(tr.badgeRu)}</span>
          <span class="index-row-arrow">${isCurrent ? 'Текущий путь ✓' : 'Выбрать →'}</span>
        </div>
      </button>
    `;
  }).join('');

  return `
    <section class="onboarding-sheet fibre">
      <div class="onboarding-head">
        <div>
          <div class="kicker">Тил Булак · Персональный старт</div>
          <h1 class="onboarding-title">Выберите свой путь в кыргызском языке</h1>
          <p class="onboarding-sub">
            Интерфейс, дневной план, словарь и тренажёры сразу подстроятся под ваш уровень.
            Если вы знаете только русский — начните с маршрута 01, все меню и подсказки будут на русском.
          </p>
        </div>
        ${
          currentTrackId
            ? `<button type="button" class="btn btn-outline btn-sm" id="close-onboarding-btn">Назад</button>`
            : ''
        }
      </div>

      <div class="track-grid">${cardsHtml}</div>

      <p class="onboarding-foot-note">
        Путь и язык интерфейса (Русский / Кыргызча) можно переключить в любой момент — весь прогресс сохраняется.
        Входной маршрут для англоязычных пользователей появится в следующем обновлении.
      </p>
    </section>
  `;
}

// === VIEW 1: TODAY (3 Calm Focus Blocks — Quiet Focus) ===
function renderHome() {
  const uiLang = getUiLang();
  const track = getTrack(store.state.profile?.track || 'heritage');
  const ctx = getMilestoneContext();
  const today = store.getTodayActions();
  const goal = ctx.dailyGoal;
  const dailyRatio = Math.min(1, today.total / Math.max(1, goal));
  const drops = store.state.drops || 0;
  const rank = getRankProgress(drops);

  const wotd = getWordOfTheDay();
  const proverb = getProverbOfTheDay();

  // Guided 3-step Daily Plan (clean tabular counters, zero nested bars)
  const planHtml = track.planSteps
    .map((step, idx) => {
      const doneVal =
        step.id === 'cards'
          ? today.cards
          : step.id === 'drills'
            ? today.drills
            : step.id === 'pure'
              ? today.pure
              : step.id === 'reading'
                ? today.readings
                : today.journal;
      const isDone = doneVal >= step.target;
      const title = uiLang === 'ky' ? step.titleKy : step.titleRu;
      const sub = uiLang === 'ky' ? step.subKy : step.subRu;
      return `
        <button type="button" class="plan-step ${isDone ? 'is-done' : ''}" data-plan-idx="${idx}">
          <span class="plan-check num" aria-hidden="true">${isDone ? '✓' : idx + 1}</span>
          <div class="plan-body">
            <div class="plan-title">${escapeHtml(title)}</div>
            <div class="plan-sub">${escapeHtml(sub)}</div>
          </div>
          <span class="index-row-meta num">${Math.min(doneVal, step.target)} / ${step.target}</span>
          <span class="index-row-arrow">→</span>
        </button>
      `;
    })
    .join('');

  const rankWord = uiLang === 'ky' ? rank.current.ky : `${rank.current.ky} (${rank.current.ru})`;
  const dropsWord = uiLang === 'ky' ? `${drops} тамчы` : `${drops} кап.`;
  const streakWord =
    ctx.effectiveStreak > 0
      ? uiLang === 'ky'
        ? `${ctx.effectiveStreak} күн`
        : `${ctx.effectiveStreak} дн.`
      : uiLang === 'ky'
        ? '1-күн'
        : 'день 1';
  const ctaLabel = today.total >= goal ? t('plan_done_btn', uiLang) : t('continue_plan_btn', uiLang);

  return `
    <section class="focus-hero fibre">
      <div class="today-date">${formatKyrgyzDate()}</div>
      <h1 class="today-greeting">${escapeHtml(getTimeGreeting())}</h1>

      <div class="focus-goal-block">
        <div class="progress-head-inline">
          <span class="focus-meta">${escapeHtml(rankWord)} · <span class="num">${escapeHtml(dropsWord)}</span> · <span class="num">${escapeHtml(streakWord)}</span></span>
          <span class="num daily-goal-count">${escapeHtml(t('daily_goal_label', uiLang))} ${today.total}/${goal}</span>
        </div>
        <div class="meter-track" style="margin-top:10px;">
          <div class="meter-fill ${today.total >= goal ? 'is-complete' : ''}" style="transform: scaleX(${dailyRatio.toFixed(3)});"></div>
        </div>
      </div>

      <div class="focus-actions">
        <button type="button" class="btn btn-ink" id="continue-plan-btn">${escapeHtml(ctaLabel)}</button>
        <button type="button" class="text-link" id="open-progress-sheet-link">${escapeHtml(t('progress_sheet_title', uiLang))}</button>
      </div>
    </section>

    <div class="section-label">
      <h2>${escapeHtml(t('daily_plan_title', uiLang))}</h2>
      <span class="kicker">${escapeHtml(uiLang === 'ky' ? track.badgeKy : track.badgeRu)}</span>
    </div>
    <div class="plan-list">${planHtml}</div>

    <article class="featured-entry fibre">
      <div class="kicker">${escapeHtml(t('wotd_kicker', uiLang))}</div>
      <div class="featured-word">${escapeHtml(wotd.kyrgyz)}</div>
      <div class="featured-meaning">${refHtml(wotd.meaningRu, wotd.meaning)}</div>
      <blockquote class="featured-quote">
        ${escapeHtml(wotd.example)}
        <small>${refHtml(wotd.exampleRu, wotd.exampleEn)}</small>
      </blockquote>
    </article>

    <div class="proverb-strip">
      <div class="proverb-text">«${escapeHtml(proverb.kyrgyz)}»</div>
      <div class="proverb-trans">${refHtml(proverb.meaningRu, proverb.meaning)}</div>
    </div>
  `;
}

// === VIEW 2: LEXICON (Сөздүк: Карточкалар / Тизме / Таза сөз) ===
function renderDictionaryRows(query) {
  const q = (query || '').trim().toLowerCase();
  const all = getAllCards();
  const filtered = q
    ? all.filter((c) => {
        const hay = `${c.kyrgyz} ${c.latin || ''} ${c.meaning || ''} ${c.meaningRu || ''} ${c.loanword || ''}`.toLowerCase();
        return hay.includes(q);
      })
    : all;

  if (filtered.length === 0) {
    return `<p style="color:var(--color-muted); padding:20px 0;">«${escapeHtml(query)}» боюнча сөз табылган жок.</p>`;
  }

  return filtered
    .map((c) => {
      const deckMeta = DECKS.find((d) => d.id === c.deck);
      const deckLabel = c.isCustom ? 'Менин сөздөрүм' : deckMeta ? deckMeta.title : '';
      const isExpanded = ui.expandedCardId === c.id;
      return `
        <div class="dict-row" data-dict-toggle="${c.id}">
          <div class="dict-row-head">
            <div class="dict-term">
              ${c.loanword ? `<span class="dict-loanword">${escapeHtml(c.loanword)}</span>` : ''}${escapeHtml(c.kyrgyz)}
            </div>
            <div class="dict-meaning">${refHtml(c.meaningRu, c.meaning, { inline: true })}</div>
            <span class="dict-deck-tag">${escapeHtml(deckLabel)}</span>
          </div>
          ${
            isExpanded
              ? `
                <div class="dict-expand">
                  ${c.example ? `<div style="font-family:var(--font-display); font-size:1rem;">${escapeHtml(c.example)}</div>` : ''}
                  ${c.exampleRu || c.exampleEn ? `<div style="color:var(--color-muted); font-size:0.84rem; margin-top:3px;">${refHtml(c.exampleRu, c.exampleEn)}</div>` : ''}
                  ${c.noteRu || c.note ? `<div style="color:var(--color-ink-2); font-size:0.82rem; margin-top:6px;">${refHtml(c.noteRu, c.note)}</div>` : ''}
                </div>
              `
              : ''
          }
        </div>
      `;
    })
    .join('');
}

function renderPureKyrgyzDrill() {
  const pool = getLoanwordCards();
  if (pool.length === 0) return '';
  if (ui.pureQuizOptions.length === 0) preparePureQuizOptions();
  const card = pool[ui.pureQuizIndex % pool.length];
  const answered = ui.pureQuizSelected !== null;
  const isOk = ui.pureQuizSelected === card.kyrgyz;

  return `
    <div class="drill-sheet">
      <div class="drill-meta">
        <span>Калка сөздүн таза кыргызчасын тандаңыз</span>
        <span>${(ui.pureQuizIndex % pool.length) + 1} / ${pool.length}${ui.pureScore.attempted ? ` · ${ui.pureScore.correct}/${ui.pureScore.attempted} туура` : ''}</span>
      </div>

      <div style="text-align:center; padding:24px 0 8px;">
        <div class="kicker">Орусча сөз (калка)</div>
        <h2 class="card-term" style="margin-top:8px; color:var(--color-accent);">${escapeHtml(card.loanword)}</h2>
        <div class="card-prompt-hint">${refHtml(card.meaningRu, card.meaning)}</div>
      </div>

      <div class="choices-grid">
        ${ui.pureQuizOptions
          .map((opt) => {
            let cls = '';
            if (answered) {
              if (opt === card.kyrgyz) cls = 'ok';
              else if (opt === ui.pureQuizSelected) cls = 'err';
            }
            return `<button type="button" class="choice-btn ${cls}" data-pure-opt="${escapeHtml(opt)}" ${answered ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
          })
          .join('')}
      </div>

      ${
        answered
          ? `
            <div class="note-box ${isOk ? 'ok' : 'err'}">
              <div style="font-weight:600; margin-bottom:4px;">
                ${isOk ? 'Туура.' : `Таза кыргызчасы: ${escapeHtml(card.kyrgyz)}`}
              </div>
              <div style="font-family:var(--font-display); margin-top:4px;">${escapeHtml(card.example)}</div>
              <div style="font-size:0.84rem; margin-top:3px; opacity:0.85;">${refHtml(card.exampleRu, card.exampleEn)}</div>
            </div>
            <div style="margin-top:18px; display:flex; justify-content:flex-end;">
              <button type="button" class="btn btn-ink" id="next-pure-btn">Кийинки →</button>
            </div>
          `
          : ''
      }
    </div>
  `;
}

function renderFlashcards() {
  const uiLang = getUiLang();
  const all = getAllCards();
  const dueCount = getDueCount();
  const customCount = (store.state.customCards || []).length;
  const dir = store.state.settings.flashcardDirection || 'ky-en';

  const headerHtml = `
    <div class="page-head">
      <div>
        <h1 class="page-title">${escapeHtml(t('lexicon_title', uiLang))}</h1>
      </div>
      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
        <div class="segmented" role="group" aria-label="Сөздүк режими">
          <button type="button" class="${ui.lexiconTab === 'cards' ? 'active' : ''}" data-lexicon-tab="cards">${escapeHtml(t('tab_cards', uiLang))}</button>
          <button type="button" class="${ui.lexiconTab === 'decks' ? 'active' : ''}" data-lexicon-tab="decks">${escapeHtml(t('tab_decks', uiLang))}</button>
          <button type="button" class="${ui.lexiconTab === 'search' ? 'active' : ''}" data-lexicon-tab="search">${escapeHtml(t('tab_list', uiLang))}</button>
          <button type="button" class="${ui.lexiconTab === 'pure' ? 'active' : ''}" data-lexicon-tab="pure">${escapeHtml(t('tab_pure', uiLang))}</button>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="open-add-card-btn">${escapeHtml(t('add_word_btn', uiLang))}</button>
      </div>
    </div>
  `;

  if (ui.lexiconTab === 'decks') {
    const track = getTrack(store.state.profile?.track || 'heritage');
    const recSet = new Set(track.recommendedDecks);
    const renderDeckRow = (deck) => {
      const cards = all.filter((c) => c.deck === deck.id);
      const mastered = cards.filter((c) => store.isCardMastered(c.id)).length;
      return `
        <button type="button" class="index-row" data-open-deck="${deck.id}">
          <div>
            <span class="index-row-title">${escapeHtml(deck.title)}</span>
            <span class="index-row-sub">${escapeHtml(deck.subtitle)}</span>
          </div>
          <span class="index-row-meta num">${mastered} / ${cards.length}</span>
          <span class="index-row-arrow">→</span>
        </button>
      `;
    };
    const recHtml = track.recommendedDecks
      .map((id) => DECKS.find((d) => d.id === id))
      .filter(Boolean)
      .map(renderDeckRow)
      .join('');
    const restDecks = DECKS.filter((d) => !recSet.has(d.id));
    const restHtml = ui.showAllDecks ? restDecks.map(renderDeckRow).join('') : '';

    return `
      ${headerHtml}
      <div class="section-label" style="margin-top:0;">
        <h2>${escapeHtml(t('recommended_decks', uiLang))}</h2>
        <span class="kicker num">${all.length}</span>
      </div>
      <div class="index-list">${recHtml}</div>
      <div class="section-label">
        <h2>${escapeHtml(t('all_decks', uiLang))} (${DECKS.length})</h2>
        <button type="button" class="text-link" id="toggle-all-decks-btn">
          ${ui.showAllDecks ? (uiLang === 'ky' ? 'Жыйноо' : 'Свернуть') : uiLang === 'ky' ? `Дагы ${restDecks.length} топтомду көрүү` : `Показать ещё ${restDecks.length}`}
        </button>
      </div>
      ${restHtml ? `<div class="index-list">${restHtml}</div>` : ''}
    `;
  }

  if (ui.lexiconTab === 'search') {
    return `
      ${headerHtml}
      <div class="search-bar-row">
        <input type="search" id="dict-search-input" class="search-input" data-ky-input="true" value="${escapeHtml(ui.searchQuery)}" placeholder="Кыргызча, орусча же англисче издөө… (мис: аялдама, отпуск, valley)" autocomplete="off" />
      </div>
      <div id="dict-results" class="dict-list">${renderDictionaryRows(ui.searchQuery)}</div>
    `;
  }

  if (ui.lexiconTab === 'pure') {
    return `
      ${headerHtml}
      ${renderPureKyrgyzDrill()}
    `;
  }

  if (ui.sessionQueue.length === 0) {
    ui.sessionQueue = buildFlashcardQueue(ui.selectedDeck);
  }

  const card = ui.sessionQueue[ui.cardIndex];

  const options = [
    { id: 'due', label: `Кайталоо керек (${dueCount})` },
    { id: 'all', label: `Бардык сөздөр (${all.length})` },
    { id: 'custom', label: `Менин сөздөрүм (${customCount})` },
    ...DECKS.map((d) => ({
      id: d.id,
      label: `${d.title} (${all.filter((c) => c.deck === d.id).length})`,
    })),
  ]
    .map(
      (o) => `<option value="${o.id}" ${ui.selectedDeck === o.id ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
    )
    .join('');

  let bodyHtml = '';

  if (!card) {
    bodyHtml = `
      <div class="index-card" style="justify-content:center; text-align:center;">
        <div>
          <p class="card-term" style="font-size:1.55rem;">Бул топтом аяктады.</p>
          <p class="card-prompt-hint" style="margin-bottom:24px;">Кайталоо үчүн башка топтомду тандаңыз же жаңы сөз кошуңуз.</p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-ink" id="reset-all-deck-btn">Бардыгын кайталоо</button>
            <button type="button" class="btn btn-outline" id="empty-add-word-btn">Сөз кошуу</button>
          </div>
        </div>
      </div>
    `;
  } else {
    const frontPrimary = dir === 'ky-en' ? escapeHtml(card.kyrgyz) : refHtml(card.meaningRu, card.meaning);
    const frontSub = dir === 'ky-en' ? 'Маанисин эстеңиз' : 'Кыргызчасын эстеңиз';
    const deckMeta = DECKS.find((d) => d.id === card.deck);
    const deckName = card.isCustom ? 'Менин сөздөрүм' : deckMeta ? deckMeta.title : 'Сөздүк';
    const srsInfo = store.state.srs[card.id];
    const intervalText = !srsInfo ? 'Жаңы' : srsInfo.interval === 0 ? 'Бүгүн' : `${srsInfo.interval} күн`;

    const typingArea =
      ui.typingMode && !ui.cardFlipped
        ? `
          <form id="fc-typing-form" class="inline-check-form">
            <input type="text" id="fc-typing-input" class="text-input" style="width:280px;" data-ky-input="true" placeholder="Кыргызчасын жазыңыз (o'→ө, u'→ү, n'→ң)" autocomplete="off" />
            <button type="submit" class="btn btn-ink">Текшерүү</button>
          </form>
        `
        : '';

    const typingFeedback = ui.typingResult
      ? `
        <div class="note-box ${ui.typingResult.ok ? 'ok' : 'err'}">
          ${
            ui.typingResult.ok
              ? `Туура: <strong>${escapeHtml(ui.typingResult.expected)}</strong>`
              : `Сиз жаздыңыз: «${escapeHtml(ui.typingResult.typed)}» — Туурасы: <strong>${escapeHtml(ui.typingResult.expected)}</strong>`
          }
        </div>
      `
      : '';

    bodyHtml = `
      <div class="index-card">
        <div class="index-card-top">
          <span>${escapeHtml(deckName)} · ${ui.cardIndex + 1} / ${ui.sessionQueue.length}</span>
          <span style="display:inline-flex; gap:12px; align-items:center;">
            <span>${intervalText}</span>
            ${card.isCustom ? `<button type="button" class="text-link" id="delete-custom-card-btn" data-id="${card.id}">Өчүрүү</button>` : ''}
          </span>
        </div>

        <div class="index-card-body">
          <h2 class="card-term" ${dir !== 'ky-en' ? 'style="font-size:1.65rem;"' : ''}>${frontPrimary}</h2>
          ${!ui.cardFlipped ? `<div class="card-prompt-hint">${frontSub}</div>` : ''}
          ${typingArea}
          ${typingFeedback}

          ${
            ui.cardFlipped
              ? `
                <div class="card-reveal">
                  <div class="card-meaning">${dir === 'ky-en' ? refHtml(card.meaningRu, card.meaning) : escapeHtml(card.kyrgyz)}</div>
                  ${
                    card.example
                      ? `
                        <div class="card-example">
                          ${escapeHtml(card.example)}
                          ${card.exampleRu || card.exampleEn ? `<div class="card-example-en">${refHtml(card.exampleRu, card.exampleEn)}</div>` : ''}
                        </div>
                      `
                      : ''
                  }
                  ${card.noteRu || card.note ? `<div class="card-note">${refHtml(card.noteRu, card.note)}</div>` : ''}
                </div>
              `
              : `
                <div style="margin-top:32px;">
                  <button type="button" class="btn btn-ink" id="flip-card-btn" style="min-width:170px;">Жообун көрүү</button>
                </div>
              `
          }
        </div>
      </div>

      ${
        ui.cardFlipped
          ? `
            <div class="srs-bar">
              <button type="button" class="srs-choice again" data-srs-rate="again">
                <strong>Кайра</strong>
                <span>1 · Бүгүн</span>
              </button>
              <button type="button" class="srs-choice hard" data-srs-rate="hard">
                <strong>Кыйын</strong>
                <span>2 · 1 күн</span>
              </button>
              <button type="button" class="srs-choice good" data-srs-rate="good">
                <strong>Жакшы</strong>
                <span>3 · 1–4 күн</span>
              </button>
              <button type="button" class="srs-choice easy" data-srs-rate="easy">
                <strong>Оңой</strong>
                <span>4 · Узак</span>
              </button>
            </div>
          `
          : `<div class="kbd-hint"><kbd>Space</kbd> ачуу · <kbd>1</kbd>–<kbd>4</kbd> баалоо</div>`
      }
    `;
  }

  return `
    ${headerHtml}

    <div class="toolbar-row">
      <select id="deck-select" class="deck-select" aria-label="Топтом тандоо">${options}</select>

      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <div class="segmented" role="group" aria-label="Багыт">
          <button type="button" class="${dir === 'ky-en' ? 'active' : ''}" data-fc-dir="ky-en">Кыргызча → Мааниси</button>
          <button type="button" class="${dir === 'en-ky' ? 'active' : ''}" data-fc-dir="en-ky">Мааниси → Кыргызча</button>
        </div>
        <button type="button" class="btn ${ui.typingMode ? 'btn-ink' : 'btn-outline'} btn-sm" id="toggle-fc-typing-btn">
          Жазып текшерүү
        </button>
      </div>
    </div>

    ${bodyHtml}
  `;
}

// === VIEW 3: GRAMMAR (Жөндөмө: Көнүгүүлөр / Жөндөмө курагыч) ===
function renderDeclinerOutput(rawWord) {
  const res = declineKyrgyzNoun(rawWord);
  if (!res) {
    return `<p style="color:var(--color-muted); font-size:0.9rem;">Жогоруга каалаган кыргызча зат атоочту жазыңыз (мисалы: Бишкек, үй, жумуш, китеп).</p>`;
  }

  const harmText = refText(
    `${res.harmony.descRu} · аягы: ${res.harmony.endDescRu}`,
    `${res.harmony.descEn} · ends in: ${res.harmony.endDescEn}`
  );

  return `
    <div class="decliner-summary">
      <span>Көптүк түрү: <strong style="font-family:var(--font-display);">${escapeHtml(res.plural)}</strong></span>
      <span>Менин: <strong style="font-family:var(--font-display);">${escapeHtml(res.poss1sg)}</strong></span>
      <span style="color:var(--color-muted);">${escapeHtml(harmText)}</span>
    </div>
    <table class="ref-table" style="margin-top:0;">
      <thead>
        <tr>
          <th>Жөндөмө</th>
          <th>Суроосу</th>
          <th>Мүчө</th>
          <th>Формасы</th>
        </tr>
      </thead>
      <tbody>
        ${res.cases
          .map(
            (c) => `
          <tr>
            <td>
              <strong>${escapeHtml(c.ky)}</strong>
              <span class="ref-secondary" style="font-size:0.78rem;">${escapeHtml(refText(c.ru, c.en))}</span>
            </td>
            <td style="color:var(--color-muted);">${escapeHtml(c.q)}</td>
            <td><code>${escapeHtml(c.suffix)}</code></td>
            <td style="font-family:var(--font-display); font-size:1.1rem; color:var(--color-accent);">${escapeHtml(c.form)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderGrammar() {
  const uiLang = getUiLang();
  const headerHtml = `
    <div class="page-head">
      <div>
        <h1 class="page-title">${escapeHtml(t('grammar_title', uiLang))}</h1>
      </div>
      <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
        <div class="segmented" role="group" aria-label="Грамматика режими">
          <button type="button" class="${ui.grammarTab === 'drills' ? 'active' : ''}" data-grammar-tab="drills">${escapeHtml(t('grammar_tab_drills', uiLang))}</button>
          <button type="button" class="${ui.grammarTab === 'decliner' ? 'active' : ''}" data-grammar-tab="decliner">${escapeHtml(t('grammar_tab_decliner', uiLang))}</button>
        </div>
        ${
          ui.grammarTab === 'drills'
            ? `<button type="button" class="text-link" id="toggle-cheatsheet-btn">${ui.showCheatsheet ? 'Жадыбалды жабуу' : '6 жөндөмө'}</button>`
            : ''
        }
      </div>
    </div>
  `;

  if (ui.grammarTab === 'decliner') {
    const samplesHtml = DECLINER_SAMPLES.map(
      (w) => `<button type="button" class="word-hint-btn" data-decliner-sample="${escapeHtml(w)}">${escapeHtml(w)}</button>`
    ).join('');

    return `
      ${headerHtml}
      <section class="decliner-box">
        <div class="decliner-input-row">
          <input type="text" id="decliner-input" class="search-input" data-ky-input="true" value="${escapeHtml(ui.declinerWord)}" placeholder="Зат атооч жазыңыз… (o'→ө, u'→ү, n'→ң)" autocomplete="off" />
          ${renderInlineLetters()}
        </div>
        <div class="decliner-samples">
          <span style="color:var(--color-muted);">Мисалдар:</span>
          ${samplesHtml}
        </div>
        <div id="decliner-output">${renderDeclinerOutput(ui.declinerWord)}</div>
      </section>
    `;
  }

  if (ui.grammarOrder.length === 0) {
    buildGrammarOrder(ui.grammarFilter);
  }
  const drill = ui.grammarOrder[ui.grammarIndex % ui.grammarOrder.length];
  const stats = store.state.grammarStats || { attempted: 0, correct: 0 };

  const filled = ui.grammarSelected
    ? ui.grammarSelected
    : ui.grammarTypedResult
      ? ui.grammarTypedResult.typed
      : '_____';
  const sentenceHtml = escapeHtml(drill.prompt).replace(
    '_____',
    `<span class="drill-blank">${escapeHtml(filled)}</span>`
  );

  const isAnswered = ui.grammarSelected !== null || ui.grammarTypedResult !== null;
  const isCorrect =
    ui.grammarSelected !== null
      ? ui.grammarSelected === drill.answer
      : ui.grammarTypedResult?.ok;

  const interactionHtml = ui.grammarTypeMode
    ? `
      <form id="grammar-type-form" class="inline-check-form" style="justify-content:flex-start;">
        <input type="text" id="grammar-type-input" class="text-input" style="width:260px;" data-ky-input="true" placeholder="Туура формасы (o'→ө, u'→ү, n'→ң)" ${isAnswered ? 'disabled' : ''} autocomplete="off" />
        ${renderInlineLetters()}
        <button type="submit" class="btn btn-ink" ${isAnswered ? 'disabled' : ''}>Текшерүү</button>
      </form>
    `
    : `
      <div class="choices-grid">
        ${drill.options
          .map((opt) => {
            let cls = '';
            if (isAnswered) {
              if (opt === drill.answer) cls = 'ok';
              else if (opt === ui.grammarSelected) cls = 'err';
            }
            return `<button type="button" class="choice-btn ${cls}" data-grammar-opt="${escapeHtml(opt)}" ${isAnswered ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
          })
          .join('')}
      </div>
    `;

  const cheatsheetHtml = ui.showCheatsheet
    ? `
      <section class="ref-panel">
        <div class="kicker">Шпаргалка · Үндөштүк жана 6 жөндөмө</div>
        <p style="font-size:0.88rem; color:var(--color-ink-2); margin:8px 0 0;">
          Жоон үндүүлөр (<em>а, ы, о, у</em>) жоон мүчө, ичке үндүүлөр (<em>э/е, и, ө, ү</em>) ичке мүчө кабыл алат.
          <em>«у»</em> дан кийин Барыш/Жатыш/Чыгыш мүчөлөрү <em>«а»</em> менен (<em>жумушта, сууга</em>), ал эми <em>«ү»</em> дөн кийин <em>«ө»</em> менен (<em>үйдө, күнгө</em>) келет.
        </p>
        <table class="ref-table">
          <thead>
            <tr>
              <th>Жөндөмө</th>
              <th>Суроосу</th>
              <th>Мүчөлөрү</th>
              <th>Мисалдар</th>
            </tr>
          </thead>
          <tbody>
            ${CASE_CHEATSHEET.map(
              (row) => `
              <tr>
                <td>
                  <strong>${escapeHtml(row.name)}</strong>
                  <span class="ref-secondary" style="font-size:0.78rem;">${refText(row.nameRu, row.nameEn)}</span>
                </td>
                <td>${escapeHtml(row.question)}</td>
                <td><code>${escapeHtml(row.suffixes)}</code></td>
                <td>${escapeHtml(row.examples)}</td>
              </tr>
            `
            ).join('')}
          </tbody>
        </table>
      </section>
    `
    : '';

  const filterOptions = [
    { id: 'all', label: t('filter_all', uiLang) },
    { id: 'cases', label: t('filter_cases', uiLang) },
    { id: 'orthography', label: t('filter_ortho', uiLang) },
    { id: 'calquefree', label: t('filter_calque', uiLang) },
    { id: 'verbs', label: t('filter_verbs', uiLang) },
    { id: 'postpositions', label: t('filter_post', uiLang) },
  ];

  return `
    ${headerHtml}

    <div class="toolbar-row">
      <select id="grammar-filter-select" class="deck-select" aria-label="Тема упражнений">
        ${filterOptions
          .map((o) => `<option value="${o.id}" ${ui.grammarFilter === o.id ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
          .join('')}
      </select>

      <div style="display:flex; gap:12px; align-items:center;">
        ${stats.attempted ? `<span class="num" style="font-size:0.84rem; color:var(--color-muted);">${stats.correct}/${stats.attempted}</span>` : ''}
        <button type="button" class="btn ${ui.grammarTypeMode ? 'btn-ink' : 'btn-outline'} btn-sm" id="toggle-grammar-type-btn">
          ${uiLang === 'ky' ? 'Кол менен жазуу' : 'Ввод вручную'}
        </button>
      </div>
    </div>

    <div class="drill-sheet">
      <div class="drill-meta">
        <span>${escapeHtml(drill.category)} (${escapeHtml(refText(drill.categoryRu, drill.categoryEn))}) · Уңгу: <strong>${escapeHtml(drill.stem)}</strong></span>
        <span>${(ui.grammarIndex % ui.grammarOrder.length) + 1} / ${ui.grammarOrder.length}</span>
      </div>

      <div class="drill-sentence">${sentenceHtml}</div>
      <div class="drill-translation">${refHtml(drill.translationRu, drill.translation)}</div>

      ${interactionHtml}

      ${
        isAnswered
          ? `
            <div class="note-box ${isCorrect ? 'ok' : 'err'}">
              <div style="font-weight:600; margin-bottom:4px;">
                ${isCorrect ? 'Туура.' : `Туура формасы: ${escapeHtml(drill.answer)}`}
              </div>
              <div>${refHtml(drill.explanationRu, drill.explanation)}</div>
            </div>
            <div style="margin-top:18px; display:flex; justify-content:flex-end;">
              <button type="button" class="btn btn-ink" id="next-grammar-btn">Кийинки →</button>
            </div>
          `
          : ''
      }
    </div>

    ${cheatsheetHtml}
  `;
}

// === VIEW 4: READING (Окуу) ===
function renderParagraphInteractive(text, reading) {
  if (ui.clozeMode) {
    let html = escapeHtml(text);
    reading.clozeTargets.forEach((word, i) => {
      const safe = escapeHtml(word);
      const regex = new RegExp(`(?<![А-Яа-яӨөҮүҢңЁё])(${safe})(?![А-Яа-яӨөҮүҢңЁё])`, 'i');
      html = html.replace(
        regex,
        `<input class="cloze-input" data-cloze-expected="${safe}" data-ky-input="true" placeholder="${safe.slice(0, 2)}…" aria-label="Боштук ${i + 1}" />`
      );
    });
    return html;
  }

  const html = escapeHtml(text);
  const keys = Object.keys(reading.glossary).sort((a, b) => b.length - a.length);
  if (keys.length === 0) return html;
  const escapedPattern = keys
    .map((k) => escapeHtml(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const regex = new RegExp(`(${escapedPattern})`, 'gi');
  return html.replace(regex, (match) => {
    const matchedKey = keys.find((k) => k.toLowerCase() === match.toLowerCase()) || match;
    const activeCls = ui.selectedGlossKey === matchedKey ? 'active-gloss' : '';
    return `<span class="gloss-word ${activeCls}" data-gloss-key="${escapeHtml(matchedKey)}">${match}</span>`;
  });
}

function renderReading() {
  const readingIdx = Math.max(0, READINGS.findIndex((r) => r.id === ui.readingId));
  const reading = READINGS[readingIdx] || READINGS[0];
  const completed = new Set(store.state.completedReadings || []);

  const readingOptionsHtml = READINGS.map((r, i) => {
    const mark = completed.has(r.id) ? ' ✓' : '';
    return `<option value="${r.id}" ${r.id === reading.id ? 'selected' : ''}>${i + 1}. ${escapeHtml(r.title)}${mark}</option>`;
  }).join('');

  const glossEntry = ui.selectedGlossKey ? reading.glossary[ui.selectedGlossKey] : null;
  const glossBarHtml = glossEntry
    ? `
      <div class="gloss-bar">
        <div>
          <strong style="font-family:var(--font-display); font-size:1.08rem; color:var(--color-accent);">${escapeHtml(ui.selectedGlossKey)}</strong>
          <span style="font-size:0.84rem; color:var(--color-muted); margin-left:8px;">уңгу: ${escapeHtml(glossEntry.base)}</span>
          <div style="font-size:0.92rem; margin-top:4px;">${refHtml(glossEntry.meaningRu, glossEntry.meaning)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="save-gloss-to-deck-btn">+ Сөздүккө кошуу</button>
      </div>
    `
    : '';

  const paragraphsHtml = reading.paragraphs
    .map((p) => `<p>${renderParagraphInteractive(p, reading)}</p>`)
    .join('');

  const questionsHtml = reading.questions
    .map((q, qi) => {
      const key = `${reading.id}-${qi}`;
      const chosen = ui.readingAnswers[key];
      return `
        <div class="endnote-q">
          <div class="endnote-q-text">${qi + 1}. ${escapeHtml(q.q)}</div>
          <div class="endnote-options">
            ${q.options
              .map((opt) => {
                let cls = '';
                if (chosen) {
                  if (opt === q.answer) cls = 'ok';
                  else if (opt === chosen) cls = 'err';
                }
                return `<button type="button" class="choice-btn ${cls}" style="padding:10px 14px; font-size:0.96rem; font-family:var(--font-body);" data-read-q="${key}" data-read-opt="${escapeHtml(opt)}" data-read-ans="${escapeHtml(q.answer)}">${escapeHtml(opt)}</button>`;
              })
              .join('')}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">${escapeHtml(t('reading_title', getUiLang()))}</h1>
      </div>
      <div class="segmented" role="group" aria-label="Режим">
        <button type="button" class="${!ui.clozeMode ? 'active' : ''}" data-cloze-set="false">${getUiLang() === 'ru' ? 'Чтение' : 'Окуу'}</button>
        <button type="button" class="${ui.clozeMode ? 'active' : ''}" data-cloze-set="true">${getUiLang() === 'ru' ? 'Пропуски (Cloze)' : 'Боштуктар'}</button>
      </div>
    </div>

    <div class="reading-bar">
      <select id="reading-select" class="deck-select reading-select" aria-label="Выбор текста">
        ${readingOptionsHtml}
      </select>
      <div class="reading-nav">
        <button type="button" class="btn btn-outline btn-sm" id="prev-reading-btn" aria-label="Предыдущий текст">←</button>
        <span class="num reading-pos">${readingIdx + 1} / ${READINGS.length}</span>
        <button type="button" class="btn btn-outline btn-sm" id="next-reading-btn" aria-label="Следующий текст">→</button>
      </div>
    </div>

    <article class="book-page">
      <div class="book-header">
        <div>
          <h2 class="book-title">${escapeHtml(reading.title)}</h2>
          <p class="book-sub">${refHtml(reading.subtitleRu, reading.subtitle, { inline: true })}</p>
        </div>
        <span class="kicker">${escapeHtml(reading.level)} · ${reading.estimatedMin} мүн</span>
      </div>

      ${glossBarHtml}

      <div class="prose">${paragraphsHtml}</div>

      ${
        ui.clozeMode
          ? `
            <div style="display:flex; gap:10px; margin-top:26px;">
              <button type="button" class="btn btn-ink btn-sm" id="check-cloze-btn">Текшерүү</button>
              <button type="button" class="btn btn-outline btn-sm" id="reveal-cloze-btn">Жоопторду көрүү</button>
            </div>
          `
          : `<p style="font-size:0.82rem; color:var(--color-muted); margin-top:24px;">Асты чийилген сөздү басып түшүндүрмөсүн көрсөңүз болот.</p>`
      }

      <div class="endnotes">
        <div class="kicker">Түшүнүү суроолору</div>
        ${questionsHtml}
      </div>
    </article>
  `;
}

// === VIEW 5: WRITING & SPEAKING (Жазуу) ===
function renderJournal() {
  const prompt = JOURNAL_PROMPTS[ui.promptIndex % JOURNAL_PROMPTS.length];
  const entries = store.state.journalEntries || [];
  const autoTranslit = Boolean(store.state.settings.autoTranslit);
  const wordCount = ui.journalDraft.trim().split(/\s+/).filter(Boolean).length;

  const hintsHtml = prompt.suggestedWords
    .map((w) => `<button type="button" class="word-hint-btn" data-insert-word="${escapeHtml(w)}">${escapeHtml(w)}</button>`)
    .join('');

  const keyboardHtml = ui.showKeyboard
    ? `
      <div class="ky-keyboard">
        ${KYRGYZ_KB_ROWS.map(
          (row) => `
          <div class="ky-kb-row">
            ${row
              .map(
                (ch) => `<button type="button" class="ky-kb-key ${SPECIAL_KYRGYZ_LETTERS.has(ch) ? 'special' : ''}" data-kb-char="${ch}">${ch}</button>`
              )
              .join('')}
          </div>
        `
        ).join('')}
      </div>
    `
    : '';

  const entriesHtml = entries.length
    ? entries
        .map(
          (e) => `
        <article class="notebook-entry">
          <div class="notebook-meta">
            <span>${escapeHtml(e.date)} · ${e.wordCount} сөз</span>
            <button type="button" class="text-link" data-delete-entry="${e.id}">Өчүрүү</button>
          </div>
          <div class="notebook-prompt">${escapeHtml(e.promptText)}</div>
          <div class="notebook-body">${escapeHtml(e.content)}</div>
        </article>
      `
        )
        .join('')
    : `<p style="color:var(--color-muted); font-size:0.92rem;">Азырынча сакталган жазмалар жок.</p>`;

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">${escapeHtml(t('journal_title', getUiLang()))}</h1>
      </div>
      <button type="button" class="text-link" id="next-prompt-btn">
        ${getUiLang() === 'ru' ? 'Другая тема' : 'Башка тема'} (${(ui.promptIndex % JOURNAL_PROMPTS.length) + 1}/${JOURNAL_PROMPTS.length})
      </button>
    </div>

    <div class="writing-sheet">
      <div class="prompt-head">
        <p class="prompt-ky">${escapeHtml(prompt.kyrgyz)}</p>
        <p class="prompt-en">${refHtml(prompt.russian, prompt.english)}</p>
        <div class="word-hints">
          <span style="color:var(--color-muted);">Сөздөр:</span>
          ${hintsHtml}
        </div>
      </div>

      <textarea id="journal-textarea" class="editor-area" data-ky-input="true" placeholder="Бул жерге кыргызча жазыңыз… (o' → ө, u' → ү, n' → ң)">${escapeHtml(ui.journalDraft)}</textarea>

      <div class="editor-bar">
        <div class="editor-controls">
          ${renderInlineLetters()}
          <label class="check-toggle" title="Латын тамгаларын автоматтык түрдө кыргыз кириллицасына которуу">
            <input type="checkbox" id="auto-translit-toggle" ${autoTranslit ? 'checked' : ''} />
            <span>Латын → Кириллица</span>
          </label>
          <button type="button" class="text-link" id="toggle-kb-btn">
            ${ui.showKeyboard ? 'Клавиатураны жабуу' : 'Клавиатура'}
          </button>
        </div>

        <div style="display:flex; align-items:center; gap:14px;">
          <span id="journal-word-count" style="font-size:0.84rem; color:var(--color-muted);">${wordCount} сөз</span>
          <button type="button" class="btn btn-ink btn-sm" id="save-journal-btn">Сактоо</button>
        </div>
      </div>

      ${keyboardHtml}

      <div class="voice-strip">
        <div>
          ${
            ui.isRecording
              ? `<span style="color:var(--color-error); font-weight:600;">Үн жазылууда…</span>`
              : `<span>Үн машыгуусу — темага кыргызча сүйлөп, кайра угуп көрүңүз.</span>`
          }
        </div>
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          ${
            ui.isRecording
              ? `<button type="button" class="btn btn-crimson btn-sm" id="stop-rec-btn">Токтотуу</button>`
              : `<button type="button" class="btn btn-outline btn-sm" id="start-rec-btn">Үн жаздыруу</button>`
          }
          ${ui.recordedAudioUrl ? `<audio controls src="${ui.recordedAudioUrl}" style="height:32px;"></audio>` : ''}
        </div>
      </div>
    </div>

    <div class="section-label">
      <h2>Күндөлүк архиви (${entries.length})</h2>
    </div>
    ${entriesHtml}
  `;
}

// === Render Router ===
function render() {
  updateTopbar();
  const container = document.getElementById('view-container');
  if (!container) return;

  if (!store.state.profile?.track || ui.showOnboarding) {
    container.innerHTML = renderOnboarding();
    bindViewEvents();
    return;
  }

  if (ui.view === 'home') container.innerHTML = renderHome();
  else if (ui.view === 'flashcards') container.innerHTML = renderFlashcards();
  else if (ui.view === 'grammar') container.innerHTML = renderGrammar();
  else if (ui.view === 'reading') container.innerHTML = renderReading();
  else if (ui.view === 'journal') container.innerHTML = renderJournal();

  bindViewEvents();
}

// === Event Binding ===
function bindKyrgyzInputListeners(root = document.getElementById('view-container')) {
  if (!root) return;
  root.querySelectorAll('[data-ky-input="true"]').forEach((el) => {
    el.addEventListener('focus', () => {
      ui.lastFocusedInput = el;
    });
    el.addEventListener('input', () => {
      const start = el.selectionStart;
      const before = el.value;
      const converted = store.state.settings.autoTranslit
        ? transliterateToKyrgyz(before)
        : applySpecialShortcuts(before);

      if (converted !== before) {
        const diff = before.length - converted.length;
        el.value = converted;
        const nextPos = Math.max(0, (start ?? converted.length) - diff);
        el.setSelectionRange(nextPos, nextPos);
      }
      if (el.id === 'journal-textarea') {
        ui.journalDraft = el.value;
        const wc = el.value.trim().split(/\s+/).filter(Boolean).length;
        const counter = document.getElementById('journal-word-count');
        if (counter) counter.textContent = `${wc} сөз`;
      }
    });
  });
}

function bindLetterButtons(root = document) {
  root.querySelectorAll('.letter-btn').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', async (e) => {
      const ch = e.shiftKey ? btn.dataset.upper : btn.dataset.char;
      if (ui.lastFocusedInput && document.body.contains(ui.lastFocusedInput)) {
        insertAtCursor(ui.lastFocusedInput, ch);
      } else {
        const fallback = root.querySelector('[data-ky-input="true"]');
        if (fallback) {
          fallback.focus();
          insertAtCursor(fallback, ch);
        } else {
          try {
            await navigator.clipboard.writeText(ch);
            showToast(`«${ch}» көчүрүлдү`);
          } catch {
            showToast(`«${ch}»`);
          }
        }
      }
    });
  });
}

function bindViewEvents() {
  const viewRoot = document.getElementById('view-container');
  bindKyrgyzInputListeners(viewRoot);
  if (viewRoot) bindLetterButtons(viewRoot);

  // Onboarding / track selection
  document.querySelectorAll('[data-select-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trackId = btn.dataset.selectTrack;
      const track = getTrack(trackId);
      store.setTrack(trackId);
      ui.showOnboarding = false;
      ui.view = 'home';
      ui.grammarFilter = track.defaultGrammarFilter;
      buildGrammarOrder(ui.grammarFilter);
      ui.readingId = track.recommendedReadingId;
      resetFlashcardQueue(track.recommendedDecks[0] || 'due');
      showToast(
        track.defaultUiLang === 'ky'
          ? `Багыт тандалды: ${track.badgeKy}`
          : `Выбран маршрут: ${track.badgeRu}`
      );
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  document.getElementById('close-onboarding-btn')?.addEventListener('click', () => {
    ui.showOnboarding = false;
    render();
  });

  document.getElementById('continue-plan-btn')?.addEventListener('click', () => {
    launchPlanStep(getNextIncompletePlanStepIndex());
  });

  document.getElementById('open-progress-sheet-link')?.addEventListener('click', openProgressModal);

  document.querySelectorAll('[data-plan-idx]').forEach((btn) => {
    btn.addEventListener('click', () => launchPlanStep(Number(btn.dataset.planIdx)));
  });

  document.getElementById('toggle-all-decks-btn')?.addEventListener('click', () => {
    ui.showAllDecks = !ui.showAllDecks;
    render();
  });

  document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.view = btn.dataset.go;
      if (btn.dataset.deck) {
        ui.lexiconTab = 'cards';
        resetFlashcardQueue(btn.dataset.deck);
      }
      if (btn.dataset.lexiconTab) {
        ui.lexiconTab = btn.dataset.lexiconTab;
        if (ui.lexiconTab === 'pure') preparePureQuizOptions();
      }
      if (btn.dataset.grammarPreset) {
        ui.grammarTab = 'drills';
        ui.grammarFilter = btn.dataset.grammarPreset;
        buildGrammarOrder(ui.grammarFilter);
      }
      render();
    });
  });

  document.querySelectorAll('[data-open-deck]').forEach((row) => {
    row.addEventListener('click', () => {
      ui.view = 'flashcards';
      ui.lexiconTab = 'cards';
      resetFlashcardQueue(row.dataset.openDeck);
      render();
    });
  });

  document.getElementById('home-add-word-btn')?.addEventListener('click', openCustomCardModal);
  document.getElementById('open-add-card-btn')?.addEventListener('click', openCustomCardModal);
  document.getElementById('empty-add-word-btn')?.addEventListener('click', openCustomCardModal);

  // Lexicon sub-tabs (Карточкалар / Тизме / Таза сөз)
  document.querySelectorAll('.segmented [data-lexicon-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.lexiconTab = btn.dataset.lexiconTab;
      if (ui.lexiconTab === 'pure' && ui.pureQuizOptions.length === 0) {
        preparePureQuizOptions();
      }
      render();
      if (ui.lexiconTab === 'search') {
        document.getElementById('dict-search-input')?.focus();
      }
    });
  });

  // Live dictionary search (updates results DOM in place without losing input focus)
  const dictSearchEl = document.getElementById('dict-search-input');
  if (dictSearchEl) {
    dictSearchEl.addEventListener('input', () => {
      ui.searchQuery = dictSearchEl.value;
      const resultsEl = document.getElementById('dict-results');
      if (resultsEl) {
        resultsEl.innerHTML = renderDictionaryRows(ui.searchQuery);
        bindDictRowToggles();
      }
    });
  }
  bindDictRowToggles();

  // Pure Kyrgyz loanword replacement quiz
  document.querySelectorAll('[data-pure-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pool = getLoanwordCards();
      const card = pool[ui.pureQuizIndex % pool.length];
      const choice = btn.dataset.pureOpt;
      ui.pureQuizSelected = choice;
      ui.pureScore.attempted += 1;
      const isOk = choice === card.kyrgyz;
      if (isOk) ui.pureScore.correct += 1;
      runWithProgressFeedback(() => store.recordPureAnswer(isOk));
      render();
    });
  });

  document.getElementById('next-pure-btn')?.addEventListener('click', () => {
    ui.pureQuizIndex = (ui.pureQuizIndex + 1) % getLoanwordCards().length;
    preparePureQuizOptions();
    render();
  });

  // Flashcards
  document.getElementById('deck-select')?.addEventListener('change', (e) => {
    resetFlashcardQueue(e.target.value);
    render();
  });

  document.getElementById('reset-all-deck-btn')?.addEventListener('click', () => {
    resetFlashcardQueue('all');
    render();
  });

  document.querySelectorAll('[data-fc-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.updateSettings({ flashcardDirection: btn.dataset.fcDir });
      ui.cardFlipped = false;
      ui.typingResult = null;
      render();
    });
  });

  document.getElementById('toggle-fc-typing-btn')?.addEventListener('click', () => {
    ui.typingMode = !ui.typingMode;
    ui.typingResult = null;
    render();
    document.getElementById('fc-typing-input')?.focus();
  });

  document.getElementById('flip-card-btn')?.addEventListener('click', () => {
    ui.cardFlipped = true;
    render();
  });

  document.getElementById('fc-typing-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const card = ui.sessionQueue[ui.cardIndex];
    const input = document.getElementById('fc-typing-input');
    if (!card || !input) return;
    const typed = input.value.trim();
    const ok = normalizeKyrgyzAnswer(typed) === normalizeKyrgyzAnswer(card.kyrgyz);
    ui.typingResult = { ok, expected: card.kyrgyz, typed };
    ui.cardFlipped = true;
    render();
  });

  document.querySelectorAll('[data-srs-rate]').forEach((btn) => {
    btn.addEventListener('click', () => rateCurrentCard(btn.dataset.srsRate));
  });

  document.getElementById('delete-custom-card-btn')?.addEventListener('click', (e) => {
    store.deleteCustomCard(e.currentTarget.dataset.id);
    resetFlashcardQueue(ui.selectedDeck);
    showToast('Өчүрүлдү');
    render();
  });

  // Grammar tabs & decliner
  document.querySelectorAll('[data-grammar-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.grammarTab = btn.dataset.grammarTab;
      render();
      if (ui.grammarTab === 'decliner') {
        document.getElementById('decliner-input')?.focus();
      }
    });
  });

  const declinerInput = document.getElementById('decliner-input');
  if (declinerInput) {
    declinerInput.addEventListener('input', () => {
      ui.declinerWord = declinerInput.value;
      const out = document.getElementById('decliner-output');
      if (out) out.innerHTML = renderDeclinerOutput(ui.declinerWord);
    });
  }

  document.querySelectorAll('[data-decliner-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.declinerWord = btn.dataset.declinerSample;
      const inp = document.getElementById('decliner-input');
      const out = document.getElementById('decliner-output');
      if (inp) inp.value = ui.declinerWord;
      if (out) out.innerHTML = renderDeclinerOutput(ui.declinerWord);
    });
  });

  // Grammar filter select
  document.getElementById('grammar-filter-select')?.addEventListener('change', (e) => {
    ui.grammarFilter = e.target.value;
    buildGrammarOrder(ui.grammarFilter);
    render();
  });

  document.querySelectorAll('[data-grammar-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.grammarFilter = btn.dataset.grammarFilter;
      buildGrammarOrder(ui.grammarFilter);
      render();
    });
  });

  document.getElementById('toggle-cheatsheet-btn')?.addEventListener('click', () => {
    ui.showCheatsheet = !ui.showCheatsheet;
    render();
  });

  document.getElementById('toggle-grammar-type-btn')?.addEventListener('click', () => {
    ui.grammarTypeMode = !ui.grammarTypeMode;
    ui.grammarSelected = null;
    ui.grammarTypedResult = null;
    render();
  });

  document.querySelectorAll('[data-grammar-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const drill = ui.grammarOrder[ui.grammarIndex % ui.grammarOrder.length];
      const choice = btn.dataset.grammarOpt;
      ui.grammarSelected = choice;
      runWithProgressFeedback(() => store.recordGrammarAnswer(drill.category, choice === drill.answer));
      render();
    });
  });

  document.getElementById('grammar-type-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const drill = ui.grammarOrder[ui.grammarIndex % ui.grammarOrder.length];
    const input = document.getElementById('grammar-type-input');
    if (!input) return;
    const typed = input.value.trim();
    const ok = normalizeKyrgyzAnswer(typed) === normalizeKyrgyzAnswer(drill.answer);
    ui.grammarTypedResult = { ok, typed };
    runWithProgressFeedback(() => store.recordGrammarAnswer(drill.category, ok));
    render();
  });

  document.getElementById('next-grammar-btn')?.addEventListener('click', () => {
    ui.grammarIndex = (ui.grammarIndex + 1) % ui.grammarOrder.length;
    ui.grammarSelected = null;
    ui.grammarTypedResult = null;
    render();
  });

  // Reading selector & prev/next
  document.getElementById('reading-select')?.addEventListener('change', (e) => {
    ui.readingId = e.target.value;
    ui.selectedGlossKey = null;
    ui.clozeMode = false;
    render();
  });

  document.getElementById('prev-reading-btn')?.addEventListener('click', () => {
    const idx = Math.max(0, READINGS.findIndex((r) => r.id === ui.readingId));
    const prev = READINGS[(idx - 1 + READINGS.length) % READINGS.length];
    ui.readingId = prev.id;
    ui.selectedGlossKey = null;
    ui.clozeMode = false;
    render();
  });

  document.getElementById('next-reading-btn')?.addEventListener('click', () => {
    const idx = Math.max(0, READINGS.findIndex((r) => r.id === ui.readingId));
    const next = READINGS[(idx + 1) % READINGS.length];
    ui.readingId = next.id;
    ui.selectedGlossKey = null;
    ui.clozeMode = false;
    render();
  });

  document.querySelectorAll('[data-reading-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.readingId = btn.dataset.readingId;
      ui.selectedGlossKey = null;
      ui.clozeMode = false;
      render();
    });
  });

  document.querySelectorAll('[data-cloze-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.clozeMode = btn.dataset.clozeSet === 'true';
      ui.selectedGlossKey = null;
      render();
    });
  });

  document.querySelectorAll('[data-gloss-key]').forEach((el) => {
    el.addEventListener('click', () => {
      ui.selectedGlossKey = el.dataset.glossKey;
      render();
    });
  });

  document.getElementById('save-gloss-to-deck-btn')?.addEventListener('click', () => {
    const reading = READINGS.find((r) => r.id === ui.readingId);
    const g = reading?.glossary[ui.selectedGlossKey];
    if (!g) return;
    store.addCustomCard({
      kyrgyz: g.base,
      meaning: g.meaning,
      meaningRu: g.meaningRu,
      example: `«${reading.title}»: ${ui.selectedGlossKey}`,
      note: 'Окуу бөлүмүнөн кошулду',
    });
    showToast(`«${g.base}» сөздүккө кошулду`);
    updateTopbar();
  });

  document.getElementById('check-cloze-btn')?.addEventListener('click', () => {
    const inputs = document.querySelectorAll('.cloze-input');
    let allOk = true;
    inputs.forEach((inp) => {
      const expected = inp.dataset.clozeExpected;
      const ok = normalizeKyrgyzAnswer(inp.value) === normalizeKyrgyzAnswer(expected);
      inp.classList.toggle('ok', ok);
      inp.classList.toggle('bad', !ok);
      if (!ok) allOk = false;
    });
    if (allOk && inputs.length > 0) {
      store.markReadingComplete(ui.readingId);
      showToast('Бардык боштуктар туура');
      updateTopbar();
    } else {
      showToast('Белгиленген сөздөрдү текшериңиз');
    }
  });

  document.getElementById('reveal-cloze-btn')?.addEventListener('click', () => {
    document.querySelectorAll('.cloze-input').forEach((inp) => {
      inp.value = inp.dataset.clozeExpected;
      inp.classList.remove('bad');
      inp.classList.add('ok');
    });
  });

  document.querySelectorAll('[data-read-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qKey = btn.dataset.readQ;
      const opt = btn.dataset.readOpt;
      const ans = btn.dataset.readAns;
      ui.readingAnswers[qKey] = opt;
      if (opt === ans) {
        runWithProgressFeedback(() => store.markReadingComplete(ui.readingId));
      }
      render();
    });
  });

  // Journal
  document.getElementById('next-prompt-btn')?.addEventListener('click', () => {
    ui.promptIndex = (ui.promptIndex + 1) % JOURNAL_PROMPTS.length;
    render();
  });

  document.querySelectorAll('[data-insert-word]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('journal-textarea');
      if (!ta) return;
      const prefix = ta.value && !ta.value.endsWith(' ') ? ' ' : '';
      insertAtCursor(ta, `${prefix}${btn.dataset.insertWord} `);
    });
  });

  document.getElementById('auto-translit-toggle')?.addEventListener('change', (e) => {
    store.updateSettings({ autoTranslit: e.target.checked });
    showToast(e.target.checked ? 'Латын → Кириллица күйгүзүлдү' : 'Авто которуу өчүрүлдү');
  });

  document.getElementById('toggle-kb-btn')?.addEventListener('click', () => {
    ui.showKeyboard = !ui.showKeyboard;
    render();
  });

  document.querySelectorAll('[data-kb-char]').forEach((keyBtn) => {
    keyBtn.addEventListener('click', () => {
      const ta = document.getElementById('journal-textarea');
      insertAtCursor(ta, keyBtn.dataset.kbChar);
    });
  });

  document.getElementById('save-journal-btn')?.addEventListener('click', () => {
    const text = ui.journalDraft.trim();
    if (!text) {
      showToast('Адегенде текст жазыңыз');
      return;
    }
    const prompt = JOURNAL_PROMPTS[ui.promptIndex % JOURNAL_PROMPTS.length];
    runWithProgressFeedback(() => {
      store.addJournalEntry({
        promptId: prompt.id,
        promptText: prompt.kyrgyz,
        content: text,
      });
    });
    ui.journalDraft = '';
    showToast('Сакталды');
    render();
  });

  document.querySelectorAll('[data-delete-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteJournalEntry(btn.dataset.deleteEntry);
      showToast('Өчүрүлдү');
      render();
    });
  });

  document.getElementById('start-rec-btn')?.addEventListener('click', startVoiceRecording);
  document.getElementById('stop-rec-btn')?.addEventListener('click', stopVoiceRecording);
}

function bindDictRowToggles() {
  document.querySelectorAll('[data-dict-toggle]').forEach((row) => {
    row.addEventListener('click', () => {
      const id = row.dataset.dictToggle;
      ui.expandedCardId = ui.expandedCardId === id ? null : id;
      const resultsEl = document.getElementById('dict-results');
      if (resultsEl) {
        resultsEl.innerHTML = renderDictionaryRows(ui.searchQuery);
        bindDictRowToggles();
      }
    });
  });
}

function rateCurrentCard(rating) {
  const card = ui.sessionQueue[ui.cardIndex];
  if (!card) return;
  runWithProgressFeedback(() => store.reviewCard(card.id, rating));

  if (rating === 'again') {
    ui.sessionQueue.push(card);
  }
  ui.cardIndex += 1;
  ui.cardFlipped = false;
  ui.typingResult = null;
  if (ui.cardIndex >= ui.sessionQueue.length) {
    ui.sessionQueue = [];
    ui.cardIndex = 0;
  }
  render();
}

async function startVoiceRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Микрофон колдолбойт');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    ui.recordingChunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) ui.recordingChunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(ui.recordingChunks, { type: 'audio/webm' });
      if (ui.recordedAudioUrl) URL.revokeObjectURL(ui.recordedAudioUrl);
      ui.recordedAudioUrl = URL.createObjectURL(blob);
      stream.getTracks().forEach((t) => t.stop());
      ui.isRecording = false;
      runWithProgressFeedback(() =>
        store.recordActivity({ xpGain: 10, dropsGain: 2, stepWeight: 1, bucket: 'journal' })
      );
      showToast('Үн жазылды');
      render();
    };
    recorder.start();
    ui.recorder = recorder;
    ui.isRecording = true;
    render();
  } catch {
    showToast('Микрофонго уруксат берилген жок');
  }
}

function stopVoiceRecording() {
  if (ui.recorder && ui.isRecording) {
    ui.recorder.stop();
  }
}

function openCustomCardModal() {
  const modal = document.getElementById('custom-card-modal');
  if (!modal) return;
  ui.modalOpener = document.activeElement;
  modal.hidden = false;
  ['kyrgyz-error', 'meaning-error'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = true;
      el.textContent = '';
    }
  });
  modal.querySelector('input[name="kyrgyz"]')?.focus();
}

function closeCustomCardModal() {
  const modal = document.getElementById('custom-card-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.getElementById('custom-card-form')?.reset();
  if (ui.modalOpener && document.body.contains(ui.modalOpener)) {
    ui.modalOpener.focus();
  }
  ui.modalOpener = null;
}

function setupGlobalEvents() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!store.state.profile?.track) {
        store.setTrack('heritage');
      }
      ui.showOnboarding = false;
      ui.view = btn.dataset.view;
      if (ui.view === 'flashcards') resetFlashcardQueue(ui.selectedDeck);
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  document.getElementById('progress-pill-btn')?.addEventListener('click', openProgressModal);
  document.getElementById('close-progress-modal-btn')?.addEventListener('click', closeProgressModal);
  document.getElementById('progress-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'progress-modal') closeProgressModal();
  });

  document.getElementById('sheet-switch-track-btn')?.addEventListener('click', () => {
    closeProgressModal();
    ui.showOnboarding = true;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  document.querySelectorAll('#progress-modal [data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.updateSettings({ theme: btn.dataset.themeChoice });
      applyTheme();
    });
  });

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }

  document.querySelectorAll('#progress-modal [data-ui-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setUiLang(btn.dataset.uiLang);
      render();
    });
  });

  document.getElementById('export-backup-btn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `til-bulak-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(getUiLang() === 'ky' ? 'Көчүрмө сакталды' : 'Копия сохранена');
  });

  document.getElementById('import-backup-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (typeof parsed !== 'object' || parsed === null) throw new Error('Invalid');
      store.state = { ...store.state, ...parsed };
      store.persist();
      showToast(getUiLang() === 'ky' ? 'Көчүрмө жүктөлдү' : 'Копия загружена');
      render();
    } catch {
      showToast(getUiLang() === 'ky' ? 'Файл форматы туура эмес' : 'Неверный формат файла');
    }
  });

  document.querySelectorAll('.ref-lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.updateSettings({ refLang: btn.dataset.refLang });
      render();
    });
  });

  const cardModal = document.getElementById('custom-card-modal');
  if (cardModal) {
    bindKyrgyzInputListeners(cardModal);
    bindLetterButtons(cardModal);
  }
  document.getElementById('close-modal-btn')?.addEventListener('click', closeCustomCardModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeCustomCardModal);
  document.getElementById('custom-card-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'custom-card-modal') closeCustomCardModal();
  });

  document.getElementById('custom-card-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const uiLang = getUiLang();
    const kyInput = form.querySelector('input[name="kyrgyz"]');
    const meanInput = form.querySelector('input[name="meaning"]');
    const kyErr = document.getElementById('kyrgyz-error');
    const meanErr = document.getElementById('meaning-error');
    const fd = new FormData(form);
    const kyrgyz = String(fd.get('kyrgyz') || '').trim();
    const meaning = String(fd.get('meaning') || '').trim();

    let firstBad = null;
    if (!kyrgyz) {
      if (kyErr) {
        kyErr.textContent = uiLang === 'ky' ? 'Кыргызча сөз жазыңыз' : 'Введите слово на кыргызском';
        kyErr.hidden = false;
      }
      firstBad = firstBad || kyInput;
    } else if (kyErr) {
      kyErr.hidden = true;
      kyErr.textContent = '';
    }

    if (!meaning) {
      if (meanErr) {
        meanErr.textContent = uiLang === 'ky' ? 'Маанисин же котормосун жазыңыз' : 'Введите перевод или значение';
        meanErr.hidden = false;
      }
      firstBad = firstBad || meanInput;
    } else if (meanErr) {
      meanErr.hidden = true;
      meanErr.textContent = '';
    }

    if (firstBad) {
      firstBad.focus();
      return;
    }

    store.addCustomCard({
      kyrgyz,
      meaning,
      example: String(fd.get('example') || ''),
      note: String(fd.get('note') || ''),
    });
    haptic(12);
    closeCustomCardModal();
    showToast(`«${kyrgyz}» кошулду`);
    if (ui.view === 'flashcards') resetFlashcardQueue(ui.selectedDeck);
    render();
  });

  document.addEventListener('keydown', (e) => {
    const progressModal = document.getElementById('progress-modal');
    const cardModalEl = document.getElementById('custom-card-modal');
    if (progressModal && !progressModal.hidden) trapModalTab(e, progressModal);
    else if (cardModalEl && !cardModalEl.hidden) trapModalTab(e, cardModalEl);

    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeCustomCardModal();
      closeProgressModal();
      return;
    }

    if (isTyping) return;

    if (ui.view === 'flashcards' && ui.sessionQueue[ui.cardIndex]) {
      if (e.code === 'Space' && !ui.cardFlipped) {
        e.preventDefault();
        ui.cardFlipped = true;
        render();
      } else if (ui.cardFlipped) {
        if (e.key === '1') rateCurrentCard('again');
        else if (e.key === '2') rateCurrentCard('hard');
        else if (e.key === '3') rateCurrentCard('good');
        else if (e.key === '4') rateCurrentCard('easy');
      }
    }
  });
}

async function init() {
  setupGlobalEvents();
  await store.init();
  store.subscribe(() => updateTopbar());
  authSync.subscribe(() => {
    const modal = document.getElementById('progress-modal');
    if (modal && !modal.hidden) renderAccountSection();
  });
  buildGrammarOrder('all');
  resetFlashcardQueue('due');
  render();

  if (
    'serviceWorker' in navigator &&
    window.location.hostname !== 'appassets.androidplatform.net' &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === 'localhost')
  ) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// Native Android Back button bridge
window.__tilBulakHandleBack = () => {
  const pModal = document.getElementById('progress-modal');
  if (pModal && !pModal.hidden) {
    closeProgressModal();
    return true;
  }
  const modal = document.getElementById('custom-card-modal');
  if (modal && !modal.hidden) {
    closeCustomCardModal();
    return true;
  }
  if (ui.showOnboarding && store.state.profile?.track) {
    ui.showOnboarding = false;
    render();
    return true;
  }
  if (ui.view !== 'home') {
    ui.view = 'home';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
  }
  return false;
};

init();
