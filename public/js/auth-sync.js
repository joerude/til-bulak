// Zero-dependency Offline-First Authentication & Cloud Sync engine for Тил Булак.
// Supports:
//   1. Supabase Auth + Postgres REST (cross-device sync for iOS PWA, Android APK, Web)
//   2. Local Node server accounts (/api/auth/*) when running locally without Supabase keys
//   3. Lossless state merging so offline progress is never overwritten on sign-in

import { getCloudConfig } from './cloud-config.js';

const SESSION_KEY = 'til-bulak-auth-session-v1';

export function mergeProgressStates(local, remote) {
  if (!remote || typeof remote !== 'object') return local;
  if (!local || typeof local !== 'object') return remote;

  const mergeMapMax = (a = {}, b = {}) => {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) {
      out[k] = Math.max(Number(out[k] || 0), Number(v || 0));
    }
    return out;
  };

  const mergeDailyActions = (a = {}, b = {}) => {
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const day of keys) {
      const da = a[day] || {};
      const db = b[day] || {};
      out[day] = {
        cards: Math.max(da.cards || 0, db.cards || 0),
        drills: Math.max(da.drills || 0, db.drills || 0),
        pure: Math.max(da.pure || 0, db.pure || 0),
        readings: Math.max(da.readings || 0, db.readings || 0),
        journal: Math.max(da.journal || 0, db.journal || 0),
        total: Math.max(da.total || 0, db.total || 0),
      };
    }
    return out;
  };

  const mergeSrs = (a = {}, b = {}) => {
    const out = { ...a };
    for (const [id, info] of Object.entries(b)) {
      const cur = out[id];
      if (!cur) {
        out[id] = info;
      } else {
        const curDate = cur.lastReviewed || '';
        const remDate = info.lastReviewed || '';
        if (remDate > curDate || (remDate === curDate && (info.reps || 0) > (cur.reps || 0))) {
          out[id] = info;
        }
      }
    }
    return out;
  };

  const mergeById = (a = [], b = []) => {
    const seen = new Map();
    for (const item of [...a, ...b]) {
      if (item && item.id && !seen.has(item.id)) seen.set(item.id, item);
    }
    return [...seen.values()];
  };

  const mergeByCategory = (a = {}, b = {}) => {
    const out = { ...a };
    for (const [cat, stats] of Object.entries(b)) {
      const cur = out[cat] || { attempted: 0, correct: 0 };
      out[cat] = {
        attempted: Math.max(cur.attempted || 0, stats.attempted || 0),
        correct: Math.max(cur.correct || 0, stats.correct || 0),
      };
    }
    return out;
  };

  const lastDate = [local.lastPracticeDate, remote.lastPracticeDate].filter(Boolean).sort().at(-1) || null;
  const localStats = local.grammarStats || {};
  const remoteStats = remote.grammarStats || {};
  const localPure = local.pureQuizStats || {};
  const remotePure = remote.pureQuizStats || {};

  return {
    ...remote,
    ...local,
    xp: Math.max(local.xp || 0, remote.xp || 0),
    drops: Math.max(local.drops || 0, remote.drops || 0),
    streak: Math.max(local.streak || 0, remote.streak || 0),
    lastPracticeDate: lastDate,
    practiceHistory: mergeMapMax(local.practiceHistory, remote.practiceHistory),
    dailyActions: mergeDailyActions(local.dailyActions, remote.dailyActions),
    srs: mergeSrs(local.srs, remote.srs),
    customCards: mergeById(local.customCards, remote.customCards),
    completedReadings: [...new Set([...(local.completedReadings || []), ...(remote.completedReadings || [])])],
    journalEntries: mergeById(local.journalEntries, remote.journalEntries),
    unlockedMilestones: [...new Set([...(local.unlockedMilestones || []), ...(remote.unlockedMilestones || [])])],
    grammarStats: {
      attempted: Math.max(localStats.attempted || 0, remoteStats.attempted || 0),
      correct: Math.max(localStats.correct || 0, remoteStats.correct || 0),
      byCategory: mergeByCategory(localStats.byCategory, remoteStats.byCategory),
    },
    pureQuizStats: {
      attempted: Math.max(localPure.attempted || 0, remotePure.attempted || 0),
      correct: Math.max(localPure.correct || 0, remotePure.correct || 0),
    },
    profile: {
      ...(remote.profile || {}),
      ...(local.profile || {}),
      track: local.profile?.track || remote.profile?.track || null,
    },
    settings: {
      ...(remote.settings || {}),
      ...(local.settings || {}),
    },
  };
}

class AuthSyncService {
  constructor() {
    this.session = null; // { provider: 'supabase' | 'local', userId, email, accessToken, refreshToken, expiresAt }
    this.syncStatus = 'idle'; // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
    this.lastSyncedAt = null;
    this.localServerAvailable = false;
    this.listeners = new Set();
    this.loadStoredSession();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.getSnapshot());
  }

  setLocalServerAvailable(available) {
    this.localServerAvailable = Boolean(available);
    this.emit();
  }

  getProvider() {
    if (getCloudConfig().configured) return 'supabase';
    if (this.localServerAvailable) return 'local';
    return 'none';
  }

  getSnapshot() {
    return {
      provider: this.getProvider(),
      user: this.session ? { id: this.session.userId, email: this.session.email } : null,
      syncStatus: this.syncStatus,
      lastSyncedAt: this.lastSyncedAt,
      cloudConfigured: getCloudConfig().configured,
    };
  }

  loadStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) this.session = JSON.parse(raw);
    } catch {
      this.session = null;
    }
  }

  saveSession(session) {
    this.session = session;
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
    this.emit();
  }

  async init() {
    const provider = this.getProvider();
    if (provider === 'local') {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            this.saveSession({ provider: 'local', userId: data.user.id, email: data.user.email });
          } else if (this.session?.provider === 'local') {
            this.saveSession(null);
          }
        }
      } catch {
        // offline
      }
    } else if (provider === 'supabase' && this.session?.provider === 'supabase') {
      await this.ensureFreshSupabaseToken().catch(() => {});
    }
    this.emit();
  }

  async ensureFreshSupabaseToken() {
    const cfg = getCloudConfig();
    if (!cfg.configured || !this.session || this.session.provider !== 'supabase') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expiresAt && this.session.expiresAt - nowSec > 90) {
      return this.session.accessToken;
    }
    if (!this.session.refreshToken) return this.session.accessToken;
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.supabaseAnonKey,
      },
      body: JSON.stringify({ refresh_token: this.session.refreshToken }),
    });
    if (!res.ok) {
      this.saveSession(null);
      return null;
    }
    const data = await res.json();
    this.saveSession({
      provider: 'supabase',
      userId: data.user?.id || this.session.userId,
      email: data.user?.email || this.session.email,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || this.session.refreshToken,
      expiresAt: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
    });
    return this.session.accessToken;
  }

  async signUp(email, password) {
    const cleanEmail = email.trim().toLowerCase();
    const provider = this.getProvider();
    if (provider === 'supabase') {
      const cfg = getCloudConfig();
      const res = await fetch(`${cfg.supabaseUrl}/auth/v1/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.supabaseAnonKey,
        },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.msg || data.error_description || data.message || 'Ошибка регистрации');
      }
      if (data.access_token && data.user) {
        this.saveSession({
          provider: 'supabase',
          userId: data.user.id,
          email: data.user.email,
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
        });
        return { user: data.user, needsEmailConfirm: false };
      }
      return { user: data.user || null, needsEmailConfirm: true };
    }

    if (provider === 'local') {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Ошибка регистрации');
      this.saveSession({ provider: 'local', userId: data.user.id, email: data.user.email });
      return { user: data.user, needsEmailConfirm: false };
    }

    throw new Error('Облачная синхронизация Supabase ещё не настроена');
  }

  async signIn(email, password) {
    const cleanEmail = email.trim().toLowerCase();
    const provider = this.getProvider();
    if (provider === 'supabase') {
      const cfg = getCloudConfig();
      const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.supabaseAnonKey,
        },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error_description || data.msg || 'Неверный email или пароль');
      }
      this.saveSession({
        provider: 'supabase',
        userId: data.user.id,
        email: data.user.email,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
      });
      return data.user;
    }

    if (provider === 'local') {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Неверный email или пароль');
      this.saveSession({ provider: 'local', userId: data.user.id, email: data.user.email });
      return data.user;
    }

    throw new Error('Облачная синхронизация Supabase ещё не настроена');
  }

  async resetPassword(email) {
    const cleanEmail = email.trim().toLowerCase();
    if (this.getProvider() !== 'supabase') {
      throw new Error('Сброс пароля по почте доступен после подключения Supabase');
    }
    const cfg = getCloudConfig();
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/recover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.supabaseAnonKey,
      },
      body: JSON.stringify({ email: cleanEmail }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.msg || data.error_description || 'Не удалось отправить письмо');
    }
    return true;
  }

  async signOut() {
    if (this.session?.provider === 'supabase') {
      const cfg = getCloudConfig();
      if (cfg.configured && this.session.accessToken) {
        fetch(`${cfg.supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: cfg.supabaseAnonKey,
            Authorization: `Bearer ${this.session.accessToken}`,
          },
        }).catch(() => {});
      }
    } else if (this.session?.provider === 'local') {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    this.syncStatus = 'idle';
    this.lastSyncedAt = null;
    this.saveSession(null);
  }

  async pullRemoteState() {
    if (!this.session) return null;
    if (this.session.provider === 'supabase') {
      const cfg = getCloudConfig();
      const token = await this.ensureFreshSupabaseToken();
      if (!token) return null;
      const res = await fetch(
        `${cfg.supabaseUrl}/rest/v1/user_progress?user_id=eq.${encodeURIComponent(this.session.userId)}&select=state`,
        {
          headers: {
            apikey: cfg.supabaseAnonKey,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) throw new Error('Sync pull failed');
      const rows = await res.json();
      return rows[0]?.state || null;
    }

    if (this.session.provider === 'local') {
      const res = await fetch('/api/sync', { cache: 'no-store' });
      if (!res.ok) throw new Error('Local sync pull failed');
      const data = await res.json();
      return data.state || null;
    }
    return null;
  }

  async pushRemoteState(state) {
    if (!this.session) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.syncStatus = 'offline';
      this.emit();
      return false;
    }

    this.syncStatus = 'syncing';
    this.emit();
    try {
      if (this.session.provider === 'supabase') {
        const cfg = getCloudConfig();
        const token = await this.ensureFreshSupabaseToken();
        if (!token) {
          this.syncStatus = 'idle';
          this.emit();
          return false;
        }
        const res = await fetch(`${cfg.supabaseUrl}/rest/v1/user_progress`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: cfg.supabaseAnonKey,
            Authorization: `Bearer ${token}`,
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify({
            user_id: this.session.userId,
            state,
          }),
        });
        if (!res.ok) throw new Error('Supabase upsert failed');
      } else if (this.session.provider === 'local') {
        const res = await fetch('/api/sync', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state),
        });
        if (!res.ok) throw new Error('Local sync push failed');
      }

      this.syncStatus = 'synced';
      this.lastSyncedAt = new Date().toISOString();
      this.emit();
      return true;
    } catch {
      this.syncStatus = navigator.onLine === false ? 'offline' : 'error';
      this.emit();
      return false;
    }
  }
}

export const authSync = new AuthSyncService();
