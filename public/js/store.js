// Local persistence store: syncs to Node server (/api/state -> data/user-state.json)
// with graceful localStorage fallback.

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
  streak: 0,
  lastPracticeDate: null,
  practiceHistory: {},
  srs: {},
  customCards: [],
  grammarStats: {
    attempted: 0,
    correct: 0,
    byCategory: {},
  },
  completedReadings: [],
  journalEntries: [],
  settings: {
    showTranslitHint: false,
    flashcardDirection: 'ky-en',
    autoTranslit: false,
    refLang: 'both',
  },
};

class Store {
  constructor() {
    this.state = structuredClone(DEFAULT_STATE);
    this.serverConnected = false;
    this.saveTimer = null;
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
    const isAndroidWebView = window.location.hostname === 'appassets.androidplatform.net';
    if (!isAndroidWebView) {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          this.state = { ...structuredClone(DEFAULT_STATE), ...data };
          this.serverConnected = true;
          localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
          this.emit();
          return;
        }
      } catch {
        // fallback to localStorage
      }
    }
    const cached = localStorage.getItem(LOCAL_KEY);
    if (cached) {
      try {
        this.state = { ...structuredClone(DEFAULT_STATE), ...JSON.parse(cached) };
      } catch {
        // ignore corrupt cache
      }
    }
    this.emit();
  }

  persist() {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
    this.emit();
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

  recordActivity(xpGain = 10) {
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
    this.state.practiceHistory = this.state.practiceHistory || {};
    this.state.practiceHistory[today] = (this.state.practiceHistory[today] || 0) + 1;
    this.persist();
  }

  // SM-2 style spaced repetition update
  // rating: 'again' | 'hard' | 'good' | 'easy'
  reviewCard(cardId, rating) {
    const prev = this.state.srs[cardId] || { interval: 0, ease: 2.5, reps: 0, dueDate: todayKey() };
    let { interval, ease, reps } = prev;

    if (rating === 'again') {
      reps = 0;
      interval = 0; // due again today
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

    this.recordActivity(rating === 'again' ? 4 : 10);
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
    this.recordActivity(15);
    return card;
  }

  deleteCustomCard(cardId) {
    this.state.customCards = (this.state.customCards || []).filter((c) => c.id !== cardId);
    delete this.state.srs[cardId];
    this.persist();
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
    this.recordActivity(isCorrect ? 12 : 5);
  }

  markReadingComplete(readingId) {
    const list = new Set(this.state.completedReadings || []);
    if (!list.has(readingId)) {
      list.add(readingId);
      this.state.completedReadings = [...list];
      this.recordActivity(25);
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
    this.recordActivity(30);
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
