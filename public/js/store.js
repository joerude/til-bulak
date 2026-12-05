// Local persistence store: syncs to Node server (/api/state -> data/user-state.json)
// with graceful localStorage fallback, plus behavioral progress & milestone tracking.

import { getTrack } from './tracks.js';
import { authSync, mergeProgressStates } from './auth-sync.js';

const LOCAL_KEY = 'til-bulak-state-v1';

export function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function offsetDateKey(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEFAULT_STATE = {
  xp: 0,
  drops: 0,
  streak: 0,
  lastPracticeDate: null,
  practiceHistory: {},
  dailyActions: {},
  srs: {},
  customCards: [],
  grammarStats: {
    attempted: 0,
    correct: 0,
    byCategory: {},
  },
  pureQuizStats: {
    attempted: 0,
    correct: 0,
  },
  completedReadings: [],
  journalEntries: [],
  unlockedMilestones: [],
  profile: {
    track: null, // null -> show onboarding selector; 'beginner' | 'heritage' | 'native'
    uiLang: null, // 'ru' | 'ru-ky' | 'ky'
    dailyGoal: 10,
    onboardedAt: null,
  },
  settings: {
    showTranslitHint: false,
    flashcardDirection: 'ky-en',
    autoTranslit: false,
    refLang: 'ru',
    theme: 'auto',
  },
};

function mergeState(raw) {
  const base = structuredClone(DEFAULT_STATE);
  if (!raw || typeof raw !== 'object') return base;
  const merged = {
    ...base,
    ...raw,
    grammarStats: { ...base.grammarStats, ...(raw.grammarStats || {}) },
    pureQuizStats: { ...base.pureQuizStats, ...(raw.pureQuizStats || {}) },
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
  // Migrate legacy XP into Drops (Тамчы) gracefully without losing existing users' effort
  if (!merged.drops && merged.xp > 0) {
    merged.drops = Math.max(1, Math.round(merged.xp / 5));
  }
  return merged;
}

class Store {
  constructor() {
    this.state = structuredClone(DEFAULT_STATE);
    this.serverConnected = false;
    this.saveTimer = null;
    this.cloudTimer = null;
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.state);
  }

  async init() {
    const host = window.location.hostname;
    const isStaticHost =
      host === 'appassets.androidplatform.net' ||
      host.endsWith('.github.io') ||
      window.location.protocol === 'file:';
    if (!isStaticHost) {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          this.state = mergeState(data);
          this.serverConnected = true;
          localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
        }
      } catch {
        // fallback to localStorage
      }
    }
    if (!this.serverConnected) {
      const cached = localStorage.getItem(LOCAL_KEY);
      if (cached) {
        try {
          this.state = mergeState(JSON.parse(cached));
        } catch {
          // ignore corrupt cache
        }
      }
    }

    authSync.setLocalServerAvailable(this.serverConnected);
    await authSync.init();
    if (authSync.session) {
      await this.syncWithCloud().catch(() => {});
    }
    window.addEventListener('online', () => {
      if (authSync.session) this.syncWithCloud().catch(() => {});
    });
    this.emit();
  }

  async syncWithCloud() {
    if (!authSync.session) return false;
    const remote = await authSync.pullRemoteState();
    if (remote) {
      this.state = mergeState(mergeProgressStates(this.state, remote));
      localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
      this.emit();
    }
    return authSync.pushRemoteState(this.state);
  }

  persist() {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
    this.emit();

    if (authSync.session) {
      clearTimeout(this.cloudTimer);
      this.cloudTimer = setTimeout(() => {
        authSync.pushRemoteState(this.state);
      }, 600);
    }

    if (!this.serverConnected) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(async () => {
      try {
        await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.state),
        });
      } catch {
        // silent retry on next mutation
      }
    }, 250);
  }

  setTrack(trackId) {
    const track = getTrack(trackId);
    this.state.profile = {
      ...(this.state.profile || {}),
      track: track.id,
      uiLang: track.defaultUiLang,
      dailyGoal: track.dailyGoal,
      onboardedAt: this.state.profile?.onboardedAt || new Date().toISOString(),
    };
    this.state.settings = {
      ...(this.state.settings || {}),
      refLang: track.defaultRefLang,
    };
    this.persist();
  }

  setUiLang(uiLang) {
    this.state.profile = {
      ...(this.state.profile || {}),
      uiLang,
    };
    this.persist();
  }

  getUiLang() {
    const raw = this.state.profile?.uiLang || (this.state.profile?.track ? getTrack(this.state.profile.track).defaultUiLang : 'ru');
    return raw === 'ky' ? 'ky' : 'ru';
  }

  getDailyGoal() {
    return this.state.profile?.dailyGoal || (this.state.profile?.track ? getTrack(this.state.profile.track).dailyGoal : 10);
  }

  getTodayActions() {
    const today = todayKey();
    const entry = (this.state.dailyActions && this.state.dailyActions[today]) || {};
    return {
      cards: entry.cards || 0,
      drills: entry.drills || 0,
      pure: entry.pure || 0,
      readings: entry.readings || 0,
      journal: entry.journal || 0,
      total: entry.total || 0,
    };
  }

  // Gentle Streak with 1 rest-day grace (Behavioral Science: loss aversion without punitive churn)
  getEffectiveStreak() {
    const hist = this.state.practiceHistory || {};
    const today = todayKey();
    const yesterday = offsetDateKey(-1);
    const twoDaysAgo = offsetDateKey(-2);

    const hasToday = (hist[today] || 0) > 0;
    const hasYesterday = (hist[yesterday] || 0) > 0;
    const hasTwoDaysAgo = (hist[twoDaysAgo] || 0) > 0;

    if (!hasToday && !hasYesterday && !hasTwoDaysAgo) {
      return { days: 0, shielded: false };
    }

    let days = 0;
    let restUsed = false;
    let shielded = false;
    let offset = hasToday ? 0 : -1;
    if (!hasToday && !hasYesterday && hasTwoDaysAgo) {
      offset = -2;
      restUsed = true;
      shielded = true;
    }

    while (offset >= -365) {
      const key = offsetDateKey(offset);
      if ((hist[key] || 0) > 0) {
        days += 1;
        offset -= 1;
      } else if (!restUsed && days > 0 && (hist[offsetDateKey(offset - 1)] || 0) > 0) {
        restUsed = true;
        shielded = true;
        offset -= 1;
      } else {
        break;
      }
    }
    return { days, shielded };
  }

  getWeekRhythm() {
    const hist = this.state.practiceHistory || {};
    const goal = this.getDailyGoal();
    const result = [];
    const dayNamesRu = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const dayNamesKy = ['Жш', 'Дш', 'Шш', 'Шр', 'Бш', 'Жм', 'Иш'];
    for (let offset = -6; offset <= 0; offset += 1) {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const key = offsetDateKey(offset);
      const count = hist[key] || 0;
      const ratio = Math.min(1, count / Math.max(1, goal));
      result.push({
        key,
        isToday: offset === 0,
        labelRu: dayNamesRu[d.getDay()],
        labelKy: dayNamesKy[d.getDay()],
        count,
        ratio,
        goalHit: count >= goal,
      });
    }
    return result;
  }

  recordActivity({ xpGain = 10, dropsGain = 1, stepWeight = 1, bucket = null } = {}) {
    const today = todayKey();
    const yesterday = offsetDateKey(-1);

    if (this.state.lastPracticeDate !== today) {
      if (this.state.lastPracticeDate === yesterday) {
        this.state.streak = (this.state.streak || 0) + 1;
      } else {
        this.state.streak = 1;
      }
      this.state.lastPracticeDate = today;
    }

    this.state.xp = (this.state.xp || 0) + xpGain;
    this.state.drops = (this.state.drops || 0) + dropsGain;
    this.state.practiceHistory = this.state.practiceHistory || {};
    this.state.practiceHistory[today] = (this.state.practiceHistory[today] || 0) + stepWeight;

    this.state.dailyActions = this.state.dailyActions || {};
    const cur = this.state.dailyActions[today] || { cards: 0, drills: 0, pure: 0, readings: 0, journal: 0, total: 0 };
    if (bucket && typeof cur[bucket] === 'number') {
      cur[bucket] += 1;
    }
    cur.total = (cur.total || 0) + stepWeight;
    this.state.dailyActions[today] = cur;

    this.persist();
  }

  recordUnlockedMilestones(milestoneIds) {
    const existing = new Set(this.state.unlockedMilestones || []);
    const newlyUnlocked = [];
    for (const id of milestoneIds) {
      if (!existing.has(id)) {
        existing.add(id);
        newlyUnlocked.push(id);
      }
    }
    if (newlyUnlocked.length > 0) {
      this.state.unlockedMilestones = [...existing];
      this.persist();
    }
    return newlyUnlocked;
  }

  // SM-2 style spaced repetition update
  // rating: 'again' | 'hard' | 'good' | 'easy'
  reviewCard(cardId, rating) {
    const prev = this.state.srs[cardId] || { interval: 0, ease: 2.5, reps: 0, dueDate: todayKey() };
    let { interval, ease, reps } = prev;

    if (rating === 'again') {
      reps = 0;
      interval = 0;
      ease = Math.max(1.3, ease - 0.2);
    } else if (rating === 'hard') {
      reps = Math.max(1, reps + 1);
      interval = interval === 0 ? 1 : Math.max(1, Math.round(interval * 1.2));
      ease = Math.max(1.3, ease - 0.15);
    } else if (rating === 'good') {
      reps += 1;
      if (reps === 1) interval = 1;
      else if (reps === 2) interval = 4;
      else interval = Math.round(interval * ease);
    } else if (rating === 'easy') {
      reps += 1;
      if (reps === 1) interval = 3;
      else interval = Math.round(Math.max(2, interval) * ease * 1.3);
      ease = Math.min(3.0, ease + 0.15);
    }

    this.state.srs[cardId] = {
      interval,
      ease: Number(ease.toFixed(2)),
      reps,
      dueDate: offsetDateKey(interval),
      lastReviewed: todayKey(),
    };

    this.recordActivity({
      xpGain: rating === 'again' ? 4 : 10,
      dropsGain: rating === 'again' ? 1 : 2,
      stepWeight: 1,
      bucket: 'cards',
    });
  }

  isCardDue(cardId) {
    const info = this.state.srs[cardId];
    if (!info) return true;
    return info.dueDate <= todayKey();
  }

  isCardMastered(cardId) {
    const info = this.state.srs[cardId];
    return Boolean(info && info.interval >= 4);
  }

  addCustomCard({ kyrgyz, meaning, meaningRu, example, note }) {
    const card = {
      id: `custom-${Date.now()}`,
      deck: 'custom',
      kyrgyz: kyrgyz.trim(),
      latin: '',
      meaning: meaning.trim(),
      meaningRu: (meaningRu || meaning).trim(),
      example: (example || '').trim(),
      exampleEn: '',
      exampleRu: '',
      note: (note || 'Жеке сөздүккө кошулган').trim(),
      noteRu: (note || 'Добавлено в личный словарь').trim(),
      isCustom: true,
    };
    this.state.customCards = [card, ...(this.state.customCards || [])];
    this.recordActivity({ xpGain: 15, dropsGain: 3, stepWeight: 1, bucket: 'cards' });
    return card;
  }

  deleteCustomCard(cardId) {
    this.state.customCards = (this.state.customCards || []).filter((c) => c.id !== cardId);
    delete this.state.srs[cardId];
    this.persist();
  }

  recordPureAnswer(isCorrect) {
    const stats = this.state.pureQuizStats || { attempted: 0, correct: 0 };
    stats.attempted += 1;
    if (isCorrect) stats.correct += 1;
    this.state.pureQuizStats = stats;
    this.recordActivity({
      xpGain: isCorrect ? 10 : 4,
      dropsGain: isCorrect ? 2 : 1,
      stepWeight: 1,
      bucket: 'pure',
    });
  }

  recordGrammarAnswer(category, isCorrect) {
    const stats = this.state.grammarStats || { attempted: 0, correct: 0, byCategory: {} };
    stats.attempted += 1;
    if (isCorrect) stats.correct += 1;
    stats.byCategory = stats.byCategory || {};
    const cat = stats.byCategory[category] || { attempted: 0, correct: 0 };
    cat.attempted += 1;
    if (isCorrect) cat.correct += 1;
    stats.byCategory[category] = cat;
    this.state.grammarStats = stats;
    this.recordActivity({
      xpGain: isCorrect ? 12 : 5,
      dropsGain: isCorrect ? 2 : 1,
      stepWeight: 1,
      bucket: 'drills',
    });
  }

  markReadingComplete(readingId) {
    const list = new Set(this.state.completedReadings || []);
    if (!list.has(readingId)) {
      list.add(readingId);
      this.state.completedReadings = [...list];
      this.recordActivity({ xpGain: 25, dropsGain: 5, stepWeight: 3, bucket: 'readings' });
    }
  }

  addJournalEntry({ promptId, promptText, content }) {
    const entry = {
      id: `entry-${Date.now()}`,
      date: todayKey(),
      createdAt: new Date().toISOString(),
      promptId,
      promptText,
      content: content.trim(),
      wordCount: content.trim().split(/\s+/).filter(Boolean).length,
    };
    this.state.journalEntries = [entry, ...(this.state.journalEntries || [])];
    this.recordActivity({ xpGain: 30, dropsGain: 6, stepWeight: 4, bucket: 'journal' });
    return entry;
  }

  deleteJournalEntry(entryId) {
    this.state.journalEntries = (this.state.journalEntries || []).filter((e) => e.id !== entryId);
    this.persist();
  }

  updateSettings(patch) {
    this.state.settings = { ...(this.state.settings || {}), ...patch };
    this.persist();
  }
}

export const store = new Store();
