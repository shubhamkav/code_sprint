// ==========================================================================
// CodeSprint — TechYug'26 Real-Time Multi-Device Server (Zero Dependencies)
// Run with: node server.js
// Works across all participant laptops/phones on the same Wi-Fi/LAN or cloud host
// ==========================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_CREDENTIALS,
  PARTICIPANTS,
  QUESTIONS,
  PUBLIC_QUESTIONS,
  CONTEST_DURATION_MS,
  evaluateParticipant,
} from './shared.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'contest-state.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const VALID_QUESTION_IDS = new Set(QUESTIONS.map((q) => q.id));
const PARTICIPANT_MAP = new Map(PARTICIPANTS.map((p) => [p.id, p]));

/* ==========================================================================
   Persistent Contest State (Survives Server Restarts)
   ========================================================================== */
function createInitialState() {
  const participants = {};
  for (const p of PARTICIPANTS) {
    participants[p.id] = {
      id: p.id,
      allowed: false,
      name: '',
      loggedInAt: null,
      submittedAt: null,
      answers: {},
      savedAt: {},
    };
  }
  return {
    timer: {
      status: 'idle', // 'idle' | 'running' | 'paused' | 'ended'
      startedAt: null,
      endsAt: null,
      remainingMs: CONTEST_DURATION_MS,
      endedAt: null,
    },
    participants,
    sessions: {
      adminTokens: [],
      userTokens: {}, // { [token]: participantId }
    },
    updatedAt: Date.now(),
  };
}

function loadStateFromDisk() {
  try {
    if (!fs.existsSync(STATE_FILE)) return createInitialState();
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const base = createInitialState();
    return {
      timer: { ...base.timer, ...(parsed.timer || {}) },
      participants: Object.fromEntries(
        PARTICIPANTS.map((p) => [
          p.id,
          { ...base.participants[p.id], ...(parsed.participants?.[p.id] || {}) },
        ])
      ),
      sessions: {
        adminTokens: Array.isArray(parsed.sessions?.adminTokens) ? parsed.sessions.adminTokens : [],
        userTokens: parsed.sessions?.userTokens && typeof parsed.sessions.userTokens === 'object'
          ? parsed.sessions.userTokens
          : {},
      },
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch (err) {
    console.error('[state] Failed to read state file, starting fresh:', err.message);
    return createInitialState();
  }
}

let state = loadStateFromDisk();

function saveStateToDisk() {
  state.updatedAt = Date.now();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, STATE_FILE);
}

/* ==========================================================================
   Server-Sent Events (SSE) Real-Time Broadcast to All Devices
   ========================================================================== */
const sseClients = new Set(); // { res, role, participantId }

function broadcastUpdate(reason = 'update') {
  const payload = JSON.stringify({ type: reason, at: Date.now(), timerStatus: state.timer.status });
  for (const client of sseClients) {
    try {
      client.res.write(`event: update\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Keep-alive ping so mobile/Wi-Fi routers never close idle SSE streams
setInterval(() => {
  for (const client of sseClients) {
    try {
      client.res.write(': ping\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 20_000).unref();

// Server-authoritative 2:00 hr timer auto-finalizer
setInterval(() => {
  if (state.timer.status === 'running' && state.timer.endsAt && Date.now() >= state.timer.endsAt) {
    state.timer.status = 'ended';
    state.timer.remainingMs = 0;
    state.timer.endedAt = state.timer.endsAt;
    saveStateToDisk();
    broadcastUpdate('timer-ended');
    console.log(`[timer] Contest ended automatically at ${new Date().toISOString()}`);
  }
}, 1000).unref();

/* ==========================================================================
   HTTP & Auth Helpers
   ========================================================================== */
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getBearerToken(req, urlObj) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return urlObj.searchParams.get('token') || '';
}

function isAdminTokenValid(token) {
  return Boolean(token) && state.sessions.adminTokens.includes(token);
}

function getParticipantIdFromToken(token) {
  if (!token) return null;
  const id = state.sessions.userTokens[token];
  return id && PARTICIPANT_MAP.has(id) ? id : null;
}

function buildAdminSnapshot() {
  const participants = PARTICIPANTS.map((meta) => {
    const pState = state.participants[meta.id];
    const evalRes = evaluateParticipant(pState, state.timer);
    return {
      ...meta,
      allowed: pState.allowed,
      name: pState.name,
      loggedInAt: pState.loggedInAt,
      submittedAt: pState.submittedAt,
      savedAt: pState.savedAt,
      evaluation: evalRes,
    };
  });

  return {
    serverNow: Date.now(),
    timer: state.timer,
    participants,
    connectedDevices: sseClients.size,
    joinUrls: getLocalLanIps().map((ip) => `http://${ip}:${PORT}/index.html`),
  };
}

function buildParticipantSnapshot(partId) {
  const pState = state.participants[partId];
  const canSeeQuestions =
    pState.allowed && (state.timer.status === 'running' || state.timer.status === 'paused');

  return {
    serverNow: Date.now(),
    timer: state.timer,
    participant: {
      id: pState.id,
      allowed: pState.allowed,
      name: pState.name,
      loggedInAt: pState.loggedInAt,
      submittedAt: pState.submittedAt,
      answers: pState.answers,
      savedAt: pState.savedAt,
    },
    // Send sanitized questions (NO grading regexes, NO points)
    questions: canSeeQuestions || pState.submittedAt || state.timer.status === 'ended'
      ? PUBLIC_QUESTIONS.map((q) => (
          canSeeQuestions ? q : { id: q.id, code: q.code, title: q.title, maxEdits: q.maxEdits, originalCode: q.originalCode }
        ))
      : [],
  };
}

function safeStaticPath(urlPath) {
  let clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/') clean = '/index.html';
  const resolved = path.resolve(__dirname, `.${clean}`);
  if (!resolved.startsWith(__dirname + path.sep) && resolved !== path.join(__dirname, 'index.html')) {
    return null;
  }
  // Never serve server.js, package files, or persisted contest-state.json!
  const rel = path.relative(__dirname, resolved);
  if (rel === 'server.js' || rel.startsWith('data') || rel.startsWith('.')) {
    return null;
  }
  return resolved;
}

/* ==========================================================================
   Request Router
   ========================================================================== */
const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = req.method || 'GET';

  try {
    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, serverNow: Date.now(), timerStatus: state.timer.status });
    }

    // SSE real-time stream (authenticated by role + token)
    if (method === 'GET' && pathname === '/api/events') {
      const token = getBearerToken(req, urlObj);
      const role = urlObj.searchParams.get('role');
      let participantId = null;

      if (role === 'admin') {
        if (!isAdminTokenValid(token)) return sendJson(res, 401, { error: 'Unauthorized' });
      } else if (role === 'user') {
        participantId = getParticipantIdFromToken(token);
        if (!participantId) return sendJson(res, 401, { error: 'Unauthorized' });
      } else {
        return sendJson(res, 400, { error: 'Invalid role' });
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, serverNow: Date.now() })}\n\n`);

      const client = { res, role, participantId };
      sseClients.add(client);
      req.on('close', () => sseClients.delete(client));
      return;
    }

    // ---- ADMIN AUTH & ACTIONS ----
    if (method === 'POST' && pathname === '/api/admin/login') {
      const { id, password } = await readJsonBody(req);
      if (String(id ?? '').trim() !== ADMIN_CREDENTIALS.id || String(password ?? '') !== ADMIN_CREDENTIALS.password) {
        return sendJson(res, 401, { error: 'Invalid Admin ID or Password.' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      state.sessions.adminTokens.push(token);
      if (state.sessions.adminTokens.length > 20) state.sessions.adminTokens.shift();
      saveStateToDisk();
      return sendJson(res, 200, { token, state: buildAdminSnapshot() });
    }

    if (method === 'POST' && pathname === '/api/admin/logout') {
      const token = getBearerToken(req, urlObj);
      state.sessions.adminTokens = state.sessions.adminTokens.filter((t) => t !== token);
      saveStateToDisk();
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/admin/state') {
      const token = getBearerToken(req, urlObj);
      if (!isAdminTokenValid(token)) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, buildAdminSnapshot());
    }

    if (method === 'POST' && pathname === '/api/admin/allow') {
      const token = getBearerToken(req, urlObj);
      if (!isAdminTokenValid(token)) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await readJsonBody(req);

      if (typeof body.all === 'boolean') {
        for (const p of PARTICIPANTS) state.participants[p.id].allowed = body.all;
      } else if (PARTICIPANT_MAP.has(body.id)) {
        state.participants[body.id].allowed = Boolean(body.allowed);
      } else {
        return sendJson(res, 400, { error: 'Invalid participant ID' });
      }

      saveStateToDisk();
      broadcastUpdate('allow-changed');
      return sendJson(res, 200, buildAdminSnapshot());
    }

    if (method === 'POST' && pathname === '/api/admin/timer') {
      const token = getBearerToken(req, urlObj);
      if (!isAdminTokenValid(token)) return sendJson(res, 401, { error: 'Unauthorized' });
      const { action } = await readJsonBody(req);
      const now = Date.now();

      if (action === 'start') {
        state.timer = {
          status: 'running',
          startedAt: now,
          endsAt: now + CONTEST_DURATION_MS,
          remainingMs: CONTEST_DURATION_MS,
          endedAt: null,
        };
      } else if (action === 'pause' && state.timer.status === 'running') {
        state.timer.remainingMs = Math.max(0, (state.timer.endsAt ?? now) - now);
        state.timer.endsAt = null;
        state.timer.status = 'paused';
      } else if (action === 'resume' && state.timer.status === 'paused') {
        state.timer.endsAt = now + Math.max(1000, state.timer.remainingMs);
        state.timer.status = 'running';
      } else if (action === 'end') {
        state.timer.status = 'ended';
        state.timer.remainingMs = 0;
        state.timer.endedAt = now;
      } else if (action === 'reset') {
        const fresh = createInitialState();
        // Keep current admin logged in across contest reset!
        fresh.sessions.adminTokens = state.sessions.adminTokens;
        state = fresh;
      } else {
        return sendJson(res, 400, { error: `Cannot perform "${action}" in current timer state.` });
      }

      saveStateToDisk();
      broadcastUpdate(`timer-${action}`);
      return sendJson(res, 200, buildAdminSnapshot());
    }

    // ---- PARTICIPANT AUTH & ACTIONS ----
    if (method === 'POST' && pathname === '/api/participant/login') {
      const { id, code, name } = await readJsonBody(req);
      const normId = String(id ?? '').trim().toUpperCase();
      const normCode = String(code ?? '').trim().toUpperCase();
      const cleanName = String(name ?? '').trim().slice(0, 60);

      const meta = PARTICIPANT_MAP.get(normId);
      if (!meta || meta.code !== normCode) {
        return sendJson(res, 401, { error: 'Invalid Participant ID or Access Code. Check your slip and try again.' });
      }

      const pState = state.participants[meta.id];
      if (!pState.allowed) {
        return sendJson(res, 403, {
          error: `ID ${meta.id} is verified, but Admin has not allowed entry yet. Please wait for Admin approval.`,
        });
      }

      if (!pState.loggedInAt) pState.loggedInAt = Date.now();
      if (cleanName) pState.name = cleanName;

      const token = crypto.randomBytes(24).toString('hex');
      state.sessions.userTokens[token] = meta.id;
      saveStateToDisk();
      broadcastUpdate('participant-login');

      return sendJson(res, 200, { token, state: buildParticipantSnapshot(meta.id) });
    }

    if (method === 'POST' && pathname === '/api/participant/logout') {
      const token = getBearerToken(req, urlObj);
      if (token && state.sessions.userTokens[token]) {
        delete state.sessions.userTokens[token];
        saveStateToDisk();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/participant/state') {
      const token = getBearerToken(req, urlObj);
      const partId = getParticipantIdFromToken(token);
      if (!partId) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, buildParticipantSnapshot(partId));
    }

    if (method === 'POST' && pathname === '/api/participant/save') {
      const token = getBearerToken(req, urlObj);
      const partId = getParticipantIdFromToken(token);
      if (!partId) return sendJson(res, 401, { error: 'Unauthorized' });

      const pState = state.participants[partId];
      if (!pState.allowed) return sendJson(res, 403, { error: 'Access locked by Admin.' });
      const inGrace =
        state.timer.status === 'ended' &&
        state.timer.endedAt &&
        Date.now() - state.timer.endedAt <= 3000;
      if (state.timer.status !== 'running' && !inGrace) {
        return sendJson(res, 409, { error: 'Contest timer is not running.' });
      }
      if (pState.submittedAt) return sendJson(res, 409, { error: 'Already submitted.' });

      const { questionId, code } = await readJsonBody(req);
      if (!VALID_QUESTION_IDS.has(questionId) || typeof code !== 'string') {
        return sendJson(res, 400, { error: 'Invalid questionId or code.' });
      }

      pState.answers[questionId] = code.slice(0, 64_000);
      pState.savedAt[questionId] = Date.now();
      saveStateToDisk();
      broadcastUpdate('code-saved');
      return sendJson(res, 200, { ok: true, savedAt: pState.savedAt[questionId], serverNow: Date.now() });
    }

    if (method === 'POST' && pathname === '/api/participant/submit') {
      const token = getBearerToken(req, urlObj);
      const partId = getParticipantIdFromToken(token);
      if (!partId) return sendJson(res, 401, { error: 'Unauthorized' });

      const pState = state.participants[partId];
      if (!pState.allowed) return sendJson(res, 403, { error: 'Access locked by Admin.' });
      if (state.timer.status === 'idle') return sendJson(res, 409, { error: 'Contest has not started.' });

      const { answers } = await readJsonBody(req);
      const canFlush =
        state.timer.status === 'running' ||
        (state.timer.status === 'ended' &&
          state.timer.endedAt &&
          Date.now() - state.timer.endedAt <= 3000);
      if (answers && typeof answers === 'object' && !pState.submittedAt && canFlush) {
        for (const [qId, code] of Object.entries(answers)) {
          if (VALID_QUESTION_IDS.has(qId) && typeof code === 'string') {
            pState.answers[qId] = code.slice(0, 64_000);
            pState.savedAt[qId] = Date.now();
          }
        }
      }

      if (!pState.submittedAt) {
        pState.submittedAt = Date.now();
        saveStateToDisk();
        broadcastUpdate('participant-submitted');
      }
      return sendJson(res, 200, buildParticipantSnapshot(partId));
    }

    // ---- STATIC FILES ----
    if (method === 'GET' || method === 'HEAD') {
      const filePath = safeStaticPath(pathname);
      if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.jpg' || ext === '.png' ? 'public, max-age=3600' : 'no-cache',
      });
      if (method === 'HEAD') return res.end();
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[server error]', err);
    sendJson(res, err.message === 'Payload too large' ? 413 : 400, { error: err.message || 'Bad request' });
  }
});

function getLocalLanIps() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

server.listen(PORT, HOST, () => {
  const ips = getLocalLanIps();
  console.log('\n==============================================================');
  console.log("  CodeSprint — TechYug'26 Multi-Device Server Running!");
  console.log('==============================================================');
  console.log(`  Local (this PC) : http://localhost:${PORT}/index.html`);
  console.log(`  Admin (this PC) : http://localhost:${PORT}/admin.html`);
  if (ips.length) {
    console.log('\n  Share these URLs with all 11 participant devices (same Wi-Fi):');
    for (const ip of ips) {
      console.log(`    User Portal   : http://${ip}:${PORT}/index.html`);
      console.log(`    Admin Portal  : http://${ip}:${PORT}/admin.html`);
    }
  }
  console.log('\n  State persisted : ' + STATE_FILE);
  console.log('==============================================================\n');
});
