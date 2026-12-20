import {
  QUESTIONS,
  SESSION_ADMIN_TOKEN_KEY,
  getRemainingMs,
  formatHMS,
  escapeHtml,
} from './shared.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
}

async function copyText(text, msg = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast('Clipboard unavailable — please copy manually.');
  }
}

// Light-dismiss fallback for <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  $$('dialog[closedby="any"]').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
  });
}

let adminToken = sessionStorage.getItem(SESSION_ADMIN_TOKEN_KEY) || '';
let snapshot = null;
let clockOffsetMs = 0;
let eventSource = null;

const loginView = $('#admin-login-view');
const dashView = $('#admin-dashboard-view');
const headerTimer = $('#admin-header-timer');
const connBadge = $('#admin-conn-badge');
const logoutBtn = $('#admin-logout-btn');
const loginError = $('#admin-login-error');
const livePreviewToggle = $('#toggle-live-scores');

function setConnStatus(status) {
  if (!connBadge) return;
  if (status === 'live') {
    connBadge.textContent = 'LIVE';
    connBadge.className = 'badge badge-emerald';
    connBadge.hidden = false;
  } else if (status === 'reconnecting') {
    connBadge.textContent = 'SYNCING...';
    connBadge.className = 'badge badge-amber';
    connBadge.hidden = false;
  } else {
    connBadge.hidden = true;
  }
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(url, { ...options, headers });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, data };
}

function disconnectEvents() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  setConnStatus('hidden');
}

function connectEvents() {
  disconnectEvents();
  if (!adminToken) return;
  eventSource = new EventSource(`/api/events?role=admin&token=${encodeURIComponent(adminToken)}`);
  eventSource.addEventListener('connected', () => setConnStatus('live'));
  eventSource.addEventListener('update', () => refreshState());
  eventSource.onerror = () => setConnStatus('reconnecting');
}

function clearSession(msg = '') {
  disconnectEvents();
  adminToken = '';
  snapshot = null;
  sessionStorage.removeItem(SESSION_ADMIN_TOKEN_KEY);
  if (msg) {
    loginError.textContent = msg;
    loginError.hidden = false;
  }
  renderDashboard();
}

async function refreshState() {
  if (!adminToken) return renderDashboard();
  try {
    const { ok, status, data } = await apiFetch('/api/admin/state');
    if (status === 401) {
      clearSession('Admin session expired. Please sign in again.');
      return;
    }
    if (!ok || !data) return;
    snapshot = data;
    if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
    renderDashboard();
  } catch {
    setConnStatus('reconnecting');
  }
}

function renderTimerControls() {
  if (!snapshot) return;
  const { status } = snapshot.timer;
  const rem = getRemainingMs(snapshot.timer, clockOffsetMs);
  const formatted = formatHMS(rem);

  $('#admin-timer-big').textContent = formatted;
  headerTimer.textContent = formatted;
  headerTimer.classList.toggle('is-warn', rem <= 10 * 60 * 1000 && status === 'running');
  headerTimer.classList.toggle('is-ended', status === 'ended');

  const badge = $('#contest-status-badge');
  const startBtn = $('#btn-start-timer');
  const pauseBtn = $('#btn-pause-timer');
  const resumeBtn = $('#btn-resume-timer');
  const endBtn = $('#btn-end-contest');

  startBtn.hidden = true;
  pauseBtn.hidden = true;
  resumeBtn.hidden = true;
  endBtn.hidden = true;

  if (status === 'idle') {
    badge.textContent = 'NOT STARTED';
    badge.className = 'badge badge-neutral';
    startBtn.hidden = false;
  } else if (status === 'running') {
    badge.textContent = 'RUNNING';
    badge.className = 'badge badge-emerald';
    pauseBtn.hidden = false;
    endBtn.hidden = false;
  } else if (status === 'paused') {
    badge.textContent = 'PAUSED';
    badge.className = 'badge badge-amber';
    resumeBtn.hidden = false;
    endBtn.hidden = false;
  } else {
    badge.textContent = 'ENDED — POINTS UNLOCKED';
    badge.className = 'badge badge-crimson';
  }
}

function getParticipantStatus(p, timerStatus) {
  if (!p.allowed) return { text: 'Locked', cls: 'badge-crimson' };
  if (p.submittedAt) return { text: 'Submitted', cls: 'badge-emerald' };
  if (timerStatus === 'ended') return { text: 'Time Up', cls: 'badge-amber' };
  if (p.loggedInAt && timerStatus === 'running') return { text: 'Coding', cls: 'badge-cyan' };
  if (p.loggedInAt) return { text: 'In Lobby', cls: 'badge-emerald' };
  return { text: 'Allowed', cls: 'badge-amber' };
}

function renderDashboard() {
  if (!adminToken || !snapshot) {
    loginView.hidden = false;
    dashView.hidden = true;
    headerTimer.hidden = true;
    logoutBtn.hidden = true;
    return;
  }

  loginView.hidden = true;
  dashView.hidden = false;
  headerTimer.hidden = false;
  logoutBtn.hidden = false;

  renderTimerControls();

  // Shareable Join URL for all 11 devices on same Wi-Fi / hosted domain
  const joinUrlEl = $('#join-url-display');
  if (joinUrlEl) {
    const shareUrl =
      location.hostname !== 'localhost' && location.hostname !== '127.0.0.1'
        ? `${location.origin}/index.html`
        : (snapshot.joinUrls?.[0] || `${location.origin}/index.html`);
    joinUrlEl.textContent = shareUrl;
    joinUrlEl.dataset.url = shareUrl;
  }

  const list = snapshot.participants || [];
  let allowedCount = 0;
  let onlineCount = 0;
  let submittedCount = 0;

  $('#participants-tbody').innerHTML = list.map((p) => {
    if (p.allowed) allowedCount++;
    if (p.loggedInAt) onlineCount++;
    if (p.submittedAt) submittedCount++;
    const st = getParticipantStatus(p, snapshot.timer.status);

    return `
      <tr>
        <th scope="row" class="mono">${String(p.num).padStart(2, '0')}</th>
        <td data-label="Participant ID" class="mono"><strong>${escapeHtml(p.id)}</strong></td>
        <td data-label="Unique Code">
          <div style="display:inline-flex;align-items:center;gap:0.45rem;">
            <code class="mono" style="color:var(--cyan);font-weight:600;">${escapeHtml(p.code)}</code>
            <button type="button" class="btn btn-ghost btn-sm" data-copy-cred="${escapeHtml(p.id)} / ${escapeHtml(p.code)}">Copy</button>
          </div>
        </td>
        <td data-label="Name">${escapeHtml(p.name || '—')}</td>
        <td data-label="Status"><span class="badge ${st.cls}">${st.text}</span></td>
        <td data-label="Modified Qs" class="mono">${p.evaluation.savedCount} / ${QUESTIONS.length}</td>
        <td data-label="Access">
          <button
            type="button"
            class="btn btn-sm ${p.allowed ? 'btn-danger' : 'btn-emerald'}"
            data-toggle-allow="${escapeHtml(p.id)}"
            data-next-allow="${!p.allowed}"
          >
            ${p.allowed ? 'Lock Entry' : 'Allow Entry'}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  $('#kpi-allowed').textContent = `${allowedCount} / ${list.length}`;
  $('#kpi-online').textContent = `${onlineCount} / ${list.length}`;
  $('#kpi-submitted').textContent = `${submittedCount} / ${list.length}`;
  const liveDevEl = $('#kpi-devices');
  if (liveDevEl) liveDevEl.textContent = `${snapshot.connectedDevices ?? 0}`;

  // Results Section (Admin ONLY)
  const showResults = snapshot.timer.status === 'ended' || livePreviewToggle.checked;
  $('#results-locked-msg').hidden = showResults;
  $('#results-table-wrap').hidden = !showResults;

  if (showResults) {
    const ranked = [...list].sort((a, b) => {
      if (b.evaluation.totalPoints !== a.evaluation.totalPoints) return b.evaluation.totalPoints - a.evaluation.totalPoints;
      if (b.evaluation.solvedCount !== a.evaluation.solvedCount) return b.evaluation.solvedCount - a.evaluation.solvedCount;
      const ta = a.evaluation.durationSec ?? Number.MAX_SAFE_INTEGER;
      const tb = b.evaluation.durationSec ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return a.evaluation.totalEdits - b.evaluation.totalEdits;
    });

    $('#results-tbody').innerHTML = ranked
      .map((p, idx) => {
        const ev = p.evaluation;
        const timeStr = ev.durationSec !== null ? formatHMS(ev.durationSec * 1000) : '—';
        return `
          <tr>
            <th scope="row" class="mono">#${idx + 1}</th>
            <td data-label="Participant">
              <strong>${escapeHtml(p.id)}</strong>
              ${p.name ? `<span class="dim"> · ${escapeHtml(p.name)}</span>` : ''}
            </td>
            <td data-label="Total Points" class="mono" style="color:var(--emerald);font-weight:700;font-size:0.95rem;">
              ${ev.totalPoints} / ${ev.maxTotalPoints}
            </td>
            <td data-label="Solved (AC)" class="mono">${ev.solvedCount} / ${QUESTIONS.length}</td>
            <td data-label="Total Edits" class="mono">${ev.totalEdits} lines</td>
            <td data-label="Time Taken" class="mono">${timeStr}</td>
            <td data-label="Submissions">
              <button type="button" class="btn btn-secondary btn-sm" data-inspect="${escapeHtml(p.id)}">Inspect Code</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }
}

function openInspectDialog(partId) {
  const p = snapshot?.participants?.find((x) => x.id === partId);
  if (!p) return;
  const ev = p.evaluation;

  $('#inspect-title').textContent = `${p.id}${p.name ? ` · ${p.name}` : ''} — ${ev.totalPoints} / ${ev.maxTotalPoints} pts`;
  $('#inspect-body').innerHTML = ev.details
    .map((d) => {
      const badgeCls =
        d.status === 'AC (Compliant)' ? 'badge-emerald'
          : d.status === 'Over Edit Limit' ? 'badge-amber'
            : d.status === 'Unattempted' || d.status === 'Unmodified' ? 'badge-neutral'
              : 'badge-crimson';
      return `
        <div class="card" style="padding:0.9rem;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">
            <div>
              <strong>${escapeHtml(d.code)} &mdash; ${escapeHtml(d.title)}</strong>
              <span class="mono dim" style="font-size:0.74rem;margin-inline-start:0.4rem;">(${d.edits}/${d.maxEdits} edits &middot; ${d.passedChecks}/${d.totalChecks} checks)</span>
            </div>
            <div style="display:flex;align-items:center;gap:0.45rem;">
              <span class="badge ${badgeCls}">${escapeHtml(d.status)}</span>
              <strong class="mono" style="color:var(--cyan);">${d.points}/${d.maxPoints} pts</strong>
            </div>
          </div>
          ${d.submitted ? `<pre class="code-preview">${escapeHtml(d.submitted)}</pre>` : `<div class="dim" style="font-size:0.8rem;margin-block-start:0.4rem;">No code submitted.</div>`}
        </div>
      `;
    })
    .join('');

  $('#inspect-dialog').showModal();
}

// Admin Login (verified on server!)
$('#admin-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#admin-id').value.trim();
  const password = $('#admin-pass').value;
  loginError.hidden = true;

  try {
    const { ok, data } = await apiFetch('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ id, password }),
    });
    if (!ok) {
      loginError.textContent = data?.error || 'Invalid Admin ID or Password.';
      loginError.hidden = false;
      return;
    }
    adminToken = data.token;
    snapshot = data.state;
    if (snapshot?.serverNow) clockOffsetMs = snapshot.serverNow - Date.now();
    sessionStorage.setItem(SESSION_ADMIN_TOKEN_KEY, adminToken);
    connectEvents();
    toast('Admin Portal unlocked.');
    renderDashboard();
  } catch {
    loginError.textContent = 'Cannot reach the CodeSprint server. Run `node server.js` first.';
    loginError.hidden = false;
  }
});

logoutBtn.addEventListener('click', async () => {
  try { await apiFetch('/api/admin/logout', { method: 'POST' }); } catch { /* ignore */ }
  clearSession('');
});

// Delegated click handlers
document.addEventListener('click', async (e) => {
  const copyBtn = e.target.closest('[data-copy-cred]');
  if (copyBtn) {
    copyText(copyBtn.dataset.copyCred, `Copied ${copyBtn.dataset.copyCred}`);
    return;
  }

  const toggleBtn = e.target.closest('[data-toggle-allow]');
  if (toggleBtn) {
    const id = toggleBtn.dataset.toggleAllow;
    const allowed = toggleBtn.dataset.nextAllow === 'true';
    const { ok, data } = await apiFetch('/api/admin/allow', {
      method: 'POST',
      body: JSON.stringify({ id, allowed }),
    });
    if (ok && data) {
      snapshot = data;
      toast(`${id} ${allowed ? 'allowed to enter!' : 'locked.'}`);
      renderDashboard();
    }
    return;
  }

  const inspectBtn = e.target.closest('[data-inspect]');
  if (inspectBtn) {
    openInspectDialog(inspectBtn.dataset.inspect);
  }
});

$('#btn-copy-join-url')?.addEventListener('click', () => {
  const url = $('#join-url-display')?.dataset.url || `${location.origin}/index.html`;
  copyText(url, `Copied ${url}`);
});

$('#btn-allow-all').addEventListener('click', async () => {
  const { ok, data } = await apiFetch('/api/admin/allow', {
    method: 'POST',
    body: JSON.stringify({ all: true }),
  });
  if (ok && data) {
    snapshot = data;
    toast('All 11 participants allowed to enter!');
    renderDashboard();
  }
});

$('#btn-lock-all').addEventListener('click', async () => {
  const { ok, data } = await apiFetch('/api/admin/allow', {
    method: 'POST',
    body: JSON.stringify({ all: false }),
  });
  if (ok && data) {
    snapshot = data;
    toast('All 11 participants locked.');
    renderDashboard();
  }
});

$('#btn-copy-creds').addEventListener('click', () => {
  const list = snapshot?.participants || [];
  const joinUrl = $('#join-url-display')?.dataset.url || `${location.origin}/index.html`;
  const lines = [
    "CodeSprint — TechYug'26 (11 Individual Participant Credentials)",
    `Portal URL: ${joinUrl}`,
    '---------------------------------------------------------------',
    ...list.map((p) => `${String(p.num).padStart(2, '0')}. ID: ${p.id}  |  Code: ${p.code}`),
  ];
  copyText(lines.join('\n'), 'All 11 IDs, codes & join URL copied!');
});

$('#btn-print-page').addEventListener('click', () => window.print());

async function timerAction(action, msg) {
  const { ok, data } = await apiFetch('/api/admin/timer', {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
  if (ok && data) {
    snapshot = data;
    if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
    toast(msg);
    renderDashboard();
  } else {
    toast(data?.error || `Timer action "${action}" failed.`);
  }
}

$('#btn-start-timer').addEventListener('click', () =>
  timerAction('start', '2:00 hr timer started on ALL connected devices!')
);
$('#btn-pause-timer').addEventListener('click', () => timerAction('pause', 'Contest timer paused.'));
$('#btn-resume-timer').addEventListener('click', () => timerAction('resume', 'Contest timer resumed.'));
$('#btn-end-contest').addEventListener('click', () =>
  timerAction('end', 'Contest ended! Total points unlocked on Admin Portal.')
);

const resetDialog = $('#reset-dialog');
$('#btn-reset-contest').addEventListener('click', () => resetDialog.showModal());
$('#confirm-reset-yes').addEventListener('click', async () => {
  resetDialog.close();
  livePreviewToggle.checked = false;
  await timerAction('reset', 'Contest reset cleanly.');
});

livePreviewToggle.addEventListener('change', () => renderDashboard());

// 1-second timer tick
setInterval(() => {
  if (!adminToken || !snapshot) return;
  renderTimerControls();
  if (snapshot.timer.status === 'running' && getRemainingMs(snapshot.timer, clockOffsetMs) === 0) {
    refreshState();
  }
}, 1000);

// Gentle fallback poll every 15s
setInterval(() => {
  if (adminToken) refreshState();
}, 15_000);

// Restore session on page reload
if (adminToken) {
  connectEvents();
  refreshState();
} else {
  renderDashboard();
}
