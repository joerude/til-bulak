import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'user-state.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSION_COOKIE = 'tb_session';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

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
    track: null,
    uiLang: null,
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

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readState() {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      grammarStats: { ...DEFAULT_STATE.grammarStats, ...(parsed.grammarStats || {}) },
      pureQuizStats: { ...DEFAULT_STATE.pureQuizStats, ...(parsed.pureQuizStats || {}) },
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      await writeState(DEFAULT_STATE);
      return structuredClone(DEFAULT_STATE);
    }
    throw err;
  }
}

async function writeState(state) {
  await ensureDataDir();
  const tempFile = `${STATE_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tempFile, STATE_FILE);
}

// Local salted scrypt user store (data/users.json, gitignored)
async function readUsersDb() {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return { users: parsed.users || {}, sessions: parsed.sessions || {} };
  } catch (err) {
    if (err.code === 'ENOENT') return { users: {}, sessions: {} };
    throw err;
  }
}

async function writeUsersDb(db) {
  await ensureDataDir();
  const tempFile = `${USERS_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(db, null, 2), 'utf-8');
  await fs.rename(tempFile, USERS_FILE);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

async function getAuthedUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const db = await readUsersDb();
  const userId = db.sessions[token];
  if (!userId || !db.users[userId]) return null;
  return { db, token, user: db.users[userId] };
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 5 * 1024 * 1024) {
      throw new Error('Request body too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

async function serveStatic(reqPath, res) {
  let cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  cleanPath = decodeURIComponent(cleanPath.split('?')[0]);
  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    if (stat.isDirectory()) {
      return serveStatic(path.join(cleanPath, 'index.html'), res);
    }
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server error');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    // === Local Auth & Per-User Sync API ===
    if (url.pathname === '/api/auth/me' && req.method === 'GET') {
      const authed = await getAuthedUser(req);
      return sendJson(res, 200, {
        user: authed ? { id: authed.user.id, email: authed.user.email } : null,
      });
    }

    if (url.pathname === '/api/auth/register' && req.method === 'POST') {
      const { email, password } = await readBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPass = String(password || '');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return sendJson(res, 400, { error: 'Введите корректный email' });
      }
      if (cleanPass.length < 6) {
        return sendJson(res, 400, { error: 'Пароль должен быть не короче 6 символов' });
      }
      const db = await readUsersDb();
      const exists = Object.values(db.users).some((u) => u.email === cleanEmail);
      if (exists) {
        return sendJson(res, 409, { error: 'Аккаунт с этим email уже существует' });
      }
      const id = crypto.randomUUID();
      const token = crypto.randomBytes(32).toString('hex');
      db.users[id] = {
        id,
        email: cleanEmail,
        passwordHash: hashPassword(cleanPass),
        createdAt: new Date().toISOString(),
        state: null,
      };
      db.sessions[token] = id;
      await writeUsersDb(db);
      return sendJson(
        res,
        201,
        { user: { id, email: cleanEmail } },
        { 'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` }
      );
    }

    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = await readBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPass = String(password || '');
      const db = await readUsersDb();
      const user = Object.values(db.users).find((u) => u.email === cleanEmail);
      if (!user || !verifyPassword(cleanPass, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Неверный email или пароль' });
      }
      const token = crypto.randomBytes(32).toString('hex');
      db.sessions[token] = user.id;
      await writeUsersDb(db);
      return sendJson(
        res,
        200,
        { user: { id: user.id, email: user.email } },
        { 'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` }
      );
    }

    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      const authed = await getAuthedUser(req);
      if (authed) {
        delete authed.db.sessions[authed.token];
        await writeUsersDb(authed.db);
      }
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` }
      );
    }

    if (url.pathname === '/api/sync' && req.method === 'GET') {
      const authed = await getAuthedUser(req);
      if (!authed) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { state: authed.user.state || null });
    }

    if (url.pathname === '/api/sync' && req.method === 'PUT') {
      const authed = await getAuthedUser(req);
      if (!authed) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await readBody(req);
      authed.user.state = body;
      authed.user.updatedAt = new Date().toISOString();
      await writeUsersDb(authed.db);
      return sendJson(res, 200, { ok: true });
    }

    // === Guest / Local File Persistence API ===
    if (url.pathname === '/api/state' && req.method === 'GET') {
      const state = await readState();
      return sendJson(res, 200, state);
    }

    if (url.pathname === '/api/state' && req.method === 'PUT') {
      const body = await readBody(req);
      const current = await readState();
      const merged = { ...current, ...body };
      await writeState(merged);
      return sendJson(res, 200, { ok: true, state: merged });
    }

    if (url.pathname === '/api/reset' && req.method === 'POST') {
      await writeState(DEFAULT_STATE);
      return sendJson(res, 200, { ok: true, state: DEFAULT_STATE });
    }

    if (url.pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { status: 'ok', app: 'Til Bulak' });
    }

    return serveStatic(url.pathname, res);
  } catch (err) {
    console.error('Request error:', err);
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Тил Булак (Til Bulak) is running locally at:`);
  console.log(`  http://127.0.0.1:${PORT}\n`);
  console.log(`  Progress is saved automatically to: ${STATE_FILE}\n`);
});
