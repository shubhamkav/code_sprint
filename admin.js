import {
  ADMIN_CREDENTIALS,
  PARTICIPANTS,
  QUESTIONS,
  SESSION_ADMIN_KEY,
  CONTEST_DURATION_MS,
  loadState,
  updateState,
  resetAllState,
  subscribeState,
  getRemainingMs,
  checkAndFinalizeTimer,
  evaluateParticipant,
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

let isAdminAuthed = sessionStorage.getItem(SESSION_ADMIN_KEY) === 'true';

const loginView = $('#admin-login-view');
const dashView = $('#admin-dashboard-view');
const headerTimer = $('#admin-header-timer');
const logoutBtn = $('#admin-logout-btn');
const loginError = $('#admin-login-error');
const livePreviewToggle = $('#toggle-live-scores');

function renderTimerControls(state) {
  const { status } = state.timer;
  const rem = getRemainingMs(state.timer);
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

function getParticipantStatus(pState, timerStatus) {
  if (!pState.allowed) return { text: 'Locked', cls: 'badge-crimson' };
  if (pState.submittedAt) return { text: 'Submitted', cls: 'badge-emerald' };
  if (timerStatus === 'ended') return { text: 'Time Up', cls: 'badge-amber' };
  if (pState.loggedInAt && timerStatus === 'running') return { text: 'Coding', cls: 'badge-cyan' };
  if (pState.loggedInAt) return { text: 'In Lobby', cls: 'badge-emerald' };
  return { text: 'Allowed', cls: 'badge-amber' };
}

function renderDashboard() {
  const state = loadState();
  checkAndFinalizeTimer(state);

  if (!isAdminAuthed) {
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

  renderTimerControls(state);

  // KPIs
  let allowedCount = 0;
  let onlineCount = 0;
  let submittedCount = 0;

  // Render 11 Participants Table
  $('#participants-tbody').innerHTML = PARTICIPANTS.map((meta) => {
    const pState = state.participants[meta.id];
    const evalRes = evaluateParticipant(pState, state.timer);
    if (pState.allowed) allowedCount++;
    if (pState.loggedInAt) onlineCount++;
    if (pState.submittedAt) submittedCount++;
    const st = getParticipantStatus(pState, state.timer.status);

    return `
      <tr>
        <th scope="row" class="mono">${String(meta.num).padStart(2, '0')}</th>
        <td data-label="Participant ID" class="mono"><strong>${escapeHtml(meta.id)}</strong></td>
        <td data-label="Unique Code">
          <div style="display:inline-flex;align-items:center;gap:0.45rem;">
            <code class="mono" style="color:var(--cyan);font-weight:600;">${escapeHtml(meta.code)}</code>
            <button type="button" class="btn btn-ghost btn-sm" data-copy-cred="${escapeHtml(meta.id)} / ${escapeHtml(meta.code)}" aria-label="Copy credentials for ${escapeHtml(meta.id)}">Copy</button>
          </div>
        </td>
        <td data-label="Name">${escapeHtml(pState.name || '—')}</td>
        <td data-label="Status"><span class="badge ${st.cls}">${st.text}</span></td>
        <td data-label="Modified Qs" class="mono">${evalRes.savedCount} / ${QUESTIONS.length}</td>
        <td data-label="Access">
          <button
            type="button"
            class="btn btn-sm ${pState.allowed ? 'btn-danger' : 'btn-emerald'}"
            data-toggle-allow="${escapeHtml(meta.id)}"
          >
            ${pState.allowed ? 'Lock Entry' : 'Allow Entry'}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  $('#kpi-allowed').textContent = `${allowedCount} / ${PARTICIPANTS.length}`;
  $('#kpi-online').textContent = `${onlineCount} / ${PARTICIPANTS.length}`;
  $('#kpi-submitted').textContent = `${submittedCount} / ${PARTICIPANTS.length}`;

  // Results Section (Admin ONLY — unlocks when 2hr contest ends, or preview checkbox)
  const showResults = state.timer.status === 'ended' || livePreviewToggle.checked;
  $('#results-locked-msg').hidden = showResults;
  $('#results-table-wrap').hidden = !showResults;

  if (showResults) {
    const ranked = PARTICIPANTS.map((meta) => {
      const pState = state.participants[meta.id];
      const ev = evaluateParticipant(pState, state.timer);
      return { meta, pState, ev };
    }).sort((a, b) => {
      if (b.ev.totalPoints !== a.ev.totalPoints) return b.ev.totalPoints - a.ev.totalPoints;
      if (b.ev.solvedCount !== a.ev.solvedCount) return b.ev.solvedCount - a.ev.solvedCount;
      const ta = a.ev.durationSec ?? Number.MAX_SAFE_INTEGER;
      const tb = b.ev.durationSec ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return a.ev.totalEdits - b.ev.totalEdits;
    });

    $('#results-tbody').innerHTML = ranked
      .map(({ meta, pState, ev }, idx) => {
        const timeStr = ev.durationSec !== null ? formatHMS(ev.durationSec * 1000) : '—';
        return `
          <tr>
            <th scope="row" class="mono">#${idx + 1}</th>
            <td data-label="Participant">
              <strong>${escapeHtml(meta.id)}</strong>
              ${pState.name ? `<span class="dim"> · ${escapeHtml(pState.name)}</span>` : ''}
            </td>
            <td data-label="Total Points" class="mono" style="color:var(--emerald);font-weight:700;font-size:0.95rem;">
              ${ev.totalPoints} / ${ev.maxTotalPoints}
            </td>
            <td data-label="Solved (AC)" class="mono">${ev.solvedCount} / ${QUESTIONS.length}</td>
            <td data-label="Total Edits" class="mono">${ev.totalEdits} lines</td>
            <td data-label="Time Taken" class="mono">${timeStr}</td>
            <td data-label="Submissions">
              <button type="button" class="btn btn-secondary btn-sm" data-inspect="${escapeHtml(meta.id)}">Inspect Code</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }
}

function openInspectDialog(partId) {
  const state = loadState();
  const meta = PARTICIPANTS.find((p) => p.id === partId);
  const pState = state.participants[partId];
  const ev = evaluateParticipant(pState, state.timer);

  $('#inspect-title').textContent = `${meta.id}${pState.name ? ` · ${pState.name}` : ''} — ${ev.totalPoints} / ${ev.maxTotalPoints} pts`;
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

// Login Handler (ID: shubhamkarn / Password: shubhamkarn)
$('#admin-login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = $('#admin-id').value.trim();
  const pass = $('#admin-pass').value;
  if (id !== ADMIN_CREDENTIALS.id || pass !== ADMIN_CREDENTIALS.password) {
    loginError.textContent = 'Invalid Admin ID or Password.';
    loginError.hidden = false;
    return;
  }
  loginError.hidden = true;
  isAdminAuthed = true;
  sessionStorage.setItem(SESSION_ADMIN_KEY, 'true');
  toast('Admin Portal unlocked.');
  renderDashboard();
});

logoutBtn.addEventListener('click', () => {
  isAdminAuthed = false;
  sessionStorage.removeItem(SESSION_ADMIN_KEY);
  renderDashboard();
});

// Delegated table clicks
document.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('[data-copy-cred]');
  if (copyBtn) {
    copyText(copyBtn.dataset.copyCred, `Copied ${copyBtn.dataset.copyCred}`);
    return;
  }

  const toggleBtn = e.target.closest('[data-toggle-allow]');
  if (toggleBtn) {
    const id = toggleBtn.dataset.toggleAllow;
    updateState((s) => {
      s.participants[id].allowed = !s.participants[id].allowed;
    });
    const nowAllowed = loadState().participants[id].allowed;
    toast(`${id} ${nowAllowed ? 'allowed to enter!' : 'locked.'}`);
    renderDashboard();
    return;
  }

  const inspectBtn = e.target.closest('[data-inspect]');
  if (inspectBtn) {
    openInspectDialog(inspectBtn.dataset.inspect);
  }
});

// Bulk Participant Access Controls
$('#btn-allow-all').addEventListener('click', () => {
  updateState((s) => {
    PARTICIPANTS.forEach((p) => { s.participants[p.id].allowed = true; });
  });
  toast('All 11 participants allowed to enter!');
  renderDashboard();
});

$('#btn-lock-all').addEventListener('click', () => {
  updateState((s) => {
    PARTICIPANTS.forEach((p) => { s.participants[p.id].allowed = false; });
  });
  toast('All 11 participants locked.');
  renderDashboard();
});

$('#btn-copy-creds').addEventListener('click', () => {
  const lines = [
    "CodeSprint — TechYug'26 (11 Individual Participant Credentials)",
    '---------------------------------------------------------------',
    ...PARTICIPANTS.map((p) => `${String(p.num).padStart(2, '0')}. ID: ${p.id}  |  Code: ${p.code}`),
  ];
  copyText(lines.join('\n'), 'All 11 IDs & unique codes copied!');
});

$('#btn-print-page').addEventListener('click', () => window.print());

// Timer Controls
$('#btn-start-timer').addEventListener('click', () => {
  const now = Date.now();
  updateState((s) => {
    s.timer.status = 'running';
    s.timer.startedAt = now;
    s.timer.remainingMs = CONTEST_DURATION_MS;
    s.timer.endsAt = now + CONTEST_DURATION_MS;
    s.timer.endedAt = null;
  });
  toast('2:00 hr timer started! All 6 questions are now live for allowed participants.');
  renderDashboard();
});

$('#btn-pause-timer').addEventListener('click', () => {
  updateState((s) => {
    if (s.timer.status === 'running') {
      s.timer.remainingMs = getRemainingMs(s.timer);
      s.timer.endsAt = null;
      s.timer.status = 'paused';
    }
  });
  toast('Contest timer paused.');
  renderDashboard();
});

$('#btn-resume-timer').addEventListener('click', () => {
  updateState((s) => {
    if (s.timer.status === 'paused') {
      s.timer.endsAt = Date.now() + Math.max(1000, s.timer.remainingMs);
      s.timer.status = 'running';
    }
  });
  toast('Contest timer resumed.');
  renderDashboard();
});

$('#btn-end-contest').addEventListener('click', () => {
  updateState((s) => {
    s.timer.status = 'ended';
    s.timer.remainingMs = 0;
    s.timer.endedAt = Date.now();
  });
  toast('Contest ended! Total points are now unlocked on Admin Portal.');
  renderDashboard();
});

const resetDialog = $('#reset-dialog');
$('#btn-reset-contest').addEventListener('click', () => resetDialog.showModal());
$('#confirm-reset-yes').addEventListener('click', () => {
  resetAllState();
  resetDialog.close();
  livePreviewToggle.checked = false;
  toast('Contest reset cleanly.');
  renderDashboard();
});

livePreviewToggle.addEventListener('change', () => renderDashboard());

// Real-time sync + 1-second clock tick
subscribeState(() => renderDashboard());
setInterval(() => {
  if (!isAdminAuthed) return;
  const state = loadState();
  const endedNow = checkAndFinalizeTimer(state);
  if (endedNow) {
    toast('2:00 hr timer completed! Total points unlocked on Admin Portal.');
    renderDashboard();
    return;
  }
  renderTimerControls(state);
}, 1000);

renderDashboard();
