import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'user-state.json');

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
  streak: 0,
  lastPracticeDate: null,
  practiceHistory: {}, // { 'YYYY-MM-DD': count }
  srs: {}, // { cardId: { interval, ease, reps, dueDate } }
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
      grammarStats: {
        ...DEFAULT_STATE.grammarStats,
        ...(parsed.grammarStats || {}),
      },
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {}),
      },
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

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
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
    if (url.pathname === '/api/state' && req.method === 'GET') {
      const state = await readState();
      return sendJson(res, 200, state);
    }

    if (url.pathname === '/api/state' && req.method === 'PUT') {
      const body = await readBody(req);
      const current = await readState();
      const merged = {
        ...current,
        ...body,
      };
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
