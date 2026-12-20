import {
  PARTICIPANTS,
  QUESTIONS,
  SESSION_USER_KEY,
  loadState,
  updateState,
  subscribeState,
  getRemainingMs,
  checkAndFinalizeTimer,
  computeLineDiff,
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
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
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

let activeUserId = sessionStorage.getItem(SESSION_USER_KEY) || null;
let activeQId = QUESTIONS[0].id;
let showingDiff = false;
let autosaveTimer = null;

// Elements
const viewLogin = $('#view-login');
const viewLobby = $('#view-lobby');
const viewContest = $('#view-contest');
const viewDone = $('#view-done');
const headerTimer = $('#header-timer');
const headerBadge = $('#header-user-badge');
const logoutBtn = $('#logout-btn');
const loginError = $('#login-error');

const qTabs = $('#q-tabs');
const editor = $('#code-editor');
const gutter = $('#editor-gutter');
const editorWrap = $('#editor-wrap');
const diffWrap = $('#diff-wrap');
const diffBtn = $('#toggle-diff-btn');
const saveStatus = $('#save-status');

function getActiveParticipant(state) {
  return activeUserId ? state.participants[activeUserId] : null;
}

function updateGutter() {
  const lines = editor.value.split('\n').length;
  gutter.innerHTML = Array.from({ length: lines }, (_, i) => i + 1).join('<br />');
}

function updateDiffAndBudget(q, code) {
  const { ops, modifiedCount } = computeLineDiff(q.originalCode, code);
  const pct = Math.min(100, Math.round((modifiedCount / q.maxEdits) * 100));
  $('#budget-text').textContent = `${modifiedCount} / ${q.maxEdits} lines`;
  $('#budget-fill').style.inlineSize = `${pct}%`;

  const box = $('#budget-box');
  box.classList.remove('is-warn', 'is-over');
  if (modifiedCount > q.maxEdits) {
    box.classList.add('is-over');
    $('#budget-hint').textContent = `Over limit by ${modifiedCount - q.maxEdits} line(s)! Judges may penalize or reject.`;
  } else if (modifiedCount === q.maxEdits) {
    box.classList.add('is-warn');
    $('#budget-hint').textContent = 'At maximum edit cap for this problem.';
  } else {
    $('#budget-hint').textContent = `${q.maxEdits - modifiedCount} line edit(s) remaining within cap.`;
  }

  diffWrap.innerHTML = ops
    .map((op) => {
      const sign = op.type === 'add' ? '+' : op.type === 'del' ? '−' : ' ';
      return `<div class="diff-row is-${op.type}"><span>${op.ln}</span><span>${sign}</span><span>${escapeHtml(op.line || ' ')}</span></div>`;
    })
    .join('');
}

function renderQuestionTabs(pState) {
  qTabs.innerHTML = QUESTIONS.map((q) => {
    const hasSaved = pState.answers?.[q.id] !== undefined && pState.answers[q.id] !== q.originalCode;
    return `
      <button type="button" role="tab" class="q-tab ${hasSaved ? 'is-saved' : ''}" data-qid="${q.id}" aria-selected="${q.id === activeQId}">
        <span class="dot-saved" aria-hidden="true"></span>
        <span>${escapeHtml(q.code)}</span>
      </button>
    `;
  }).join('');

  const savedTotal = QUESTIONS.filter((q) => pState.answers?.[q.id] !== undefined && pState.answers[q.id] !== q.originalCode).length;
  $('#saved-count-label').textContent = `${savedTotal} / ${QUESTIONS.length} Modified`;
}

function loadQuestion(qId, state, preserveTextarea = false) {
  activeQId = qId;
  const q = QUESTIONS.find((x) => x.id === qId) || QUESTIONS[0];
  const pState = getActiveParticipant(state);
  if (!pState) return;

  $('#q-code').textContent = q.code;
  $('#q-diff').textContent = `${q.difficulty} · Max ${q.maxEdits} edits`;
  $('#q-title').textContent = q.title;
  $('#q-desc').textContent = q.description;
  $('#q-in').textContent = q.sampleInput;
  $('#q-out').textContent = q.expectedOutput;
  $('#q-filename').textContent = `${q.id.replace('-', '_')}.c`;

  const storedCode = pState.answers?.[q.id] ?? q.originalCode;
  if (!preserveTextarea) {
    editor.value = storedCode;
    updateGutter();
  }
  updateDiffAndBudget(q, editor.value);
  renderQuestionTabs(pState);
}

function persistCurrentCode(showMsg = false) {
  if (!activeUserId) return;
  const state = loadState();
  if (state.timer.status !== 'running') return;
  const pState = getActiveParticipant(state);
  if (!pState || !pState.allowed || pState.submittedAt) return;

  const val = editor.value;
  updateState((s) => {
    s.participants[activeUserId].answers[activeQId] = val;
    s.participants[activeUserId].savedAt[activeQId] = Date.now();
  });
  saveStatus.textContent = `Saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  renderQuestionTabs(loadState().participants[activeUserId]);
  if (showMsg) toast('Code saved to contest sheet.');
}

function renderView() {
  const state = loadState();
  checkAndFinalizeTimer(state);
  const pState = getActiveParticipant(state);

  // Logged out OR Admin blocked/revoked participant mid-session
  if (!activeUserId || !pState || !pState.allowed) {
    if (activeUserId && pState && !pState.allowed) {
      loginError.textContent = `Access for ${activeUserId} is currently locked by Admin. Wait for Admin to allow your ID.`;
      loginError.hidden = false;
      activeUserId = null;
      sessionStorage.removeItem(SESSION_USER_KEY);
    }
    viewLogin.hidden = false;
    viewLobby.hidden = true;
    viewContest.hidden = true;
    viewDone.hidden = true;
    headerTimer.hidden = true;
    headerBadge.hidden = true;
    logoutBtn.hidden = true;
    return;
  }

  headerBadge.hidden = false;
  headerBadge.textContent = pState.name ? `${pState.id} · ${pState.name}` : pState.id;
  logoutBtn.hidden = false;
  headerTimer.hidden = false;

  const rem = getRemainingMs(state.timer);
  headerTimer.textContent = formatHMS(rem);
  headerTimer.classList.remove('is-warn', 'is-ended');
  if (state.timer.status === 'ended') headerTimer.classList.add('is-ended');
  else if (rem <= 10 * 60 * 1000 && state.timer.status === 'running') headerTimer.classList.add('is-warn');

  // Ended or already submitted -> NO POINTS SHOWN!
  if (pState.submittedAt || state.timer.status === 'ended') {
    viewLogin.hidden = true;
    viewLobby.hidden = true;
    viewContest.hidden = true;
    viewDone.hidden = false;

    $('#done-badge').textContent = state.timer.status === 'ended' && !pState.submittedAt ? 'TIME UP — AUTO-RECORDED' : 'SUBMISSION RECORDED';
    $('#done-summary-tbody').innerHTML = QUESTIONS.map((q) => {
      const ans = pState.answers?.[q.id];
      const { modifiedCount } = ans !== undefined ? computeLineDiff(q.originalCode, ans) : { modifiedCount: 0 };
      const status = ans !== undefined && modifiedCount > 0 ? 'Submitted' : 'Unmodified';
      return `
        <tr>
          <th scope="row">${escapeHtml(q.code)} &mdash; ${escapeHtml(q.title)}</th>
          <td data-label="Recorded"><span class="badge ${status === 'Submitted' ? 'badge-emerald' : 'badge-neutral'}">${status}</span></td>
          <td data-label="Lines Modified" class="mono">${modifiedCount} / ${q.maxEdits}</td>
        </tr>
      `;
    }).join('');
    return;
  }

  // Waiting lobby before Admin starts 2:00 hr timer
  if (state.timer.status === 'idle') {
    viewLogin.hidden = true;
    viewLobby.hidden = false;
    viewContest.hidden = true;
    viewDone.hidden = true;
    $('#lobby-id-label').textContent = pState.id;
    return;
  }

  // Active contest (running or paused)
  viewLogin.hidden = true;
  viewLobby.hidden = true;
  viewContest.hidden = false;
  viewDone.hidden = true;

  const isPaused = state.timer.status === 'paused';
  $('#paused-banner').hidden = !isPaused;
  editor.disabled = isPaused;
  $('#save-btn').disabled = isPaused;
  $('#reset-code-btn').disabled = isPaused;
  $('#final-submit-btn').disabled = isPaused;

  const wasContestVisible = document.activeElement === editor;
  loadQuestion(activeQId, state, wasContestVisible);
}

// Participant Login Handler
$('#login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = $('#part-id').value.trim().toUpperCase();
  const code = $('#part-code').value.trim().toUpperCase();
  const name = $('#part-name').value.trim();

  const match = PARTICIPANTS.find((p) => p.id === id && p.code === code);
  if (!match) {
    loginError.textContent = 'Invalid Participant ID or Access Code. Check your slip and try again.';
    loginError.hidden = false;
    return;
  }

  const state = loadState();
  if (!state.participants[match.id]?.allowed) {
    loginError.textContent = `ID ${match.id} is verified, but Admin has not allowed entry yet. Please wait for Admin approval.`;
    loginError.hidden = false;
    return;
  }

  loginError.hidden = true;
  activeUserId = match.id;
  sessionStorage.setItem(SESSION_USER_KEY, activeUserId);
  updateState((s) => {
    const p = s.participants[activeUserId];
    if (!p.loggedInAt) p.loggedInAt = Date.now();
    if (name) p.name = name;
  });
  toast(`Welcome ${match.id}!`);
  renderView();
});

logoutBtn.addEventListener('click', () => {
  clearTimeout(autosaveTimer);
  activeUserId = null;
  sessionStorage.removeItem(SESSION_USER_KEY);
  renderView();
});

qTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.q-tab');
  if (!btn || btn.dataset.qid === activeQId) return;
  persistCurrentCode(false);
  showingDiff = false;
  editorWrap.hidden = false;
  diffWrap.hidden = true;
  diffBtn.setAttribute('aria-pressed', 'false');
  diffBtn.textContent = 'Inspect Diff';
  loadQuestion(btn.dataset.qid, loadState(), false);
});

editor.addEventListener('input', () => {
  updateGutter();
  const q = QUESTIONS.find((x) => x.id === activeQId);
  updateDiffAndBudget(q, editor.value);
  saveStatus.textContent = 'Unsaved changes...';
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => persistCurrentCode(false), 450);
});

editor.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    editor.setRangeText('    ', editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }
});

diffBtn.addEventListener('click', () => {
  showingDiff = !showingDiff;
  editorWrap.hidden = showingDiff;
  diffWrap.hidden = !showingDiff;
  diffBtn.setAttribute('aria-pressed', String(showingDiff));
  diffBtn.textContent = showingDiff ? 'Back to Editor' : 'Inspect Diff';
  if (showingDiff) {
    const q = QUESTIONS.find((x) => x.id === activeQId);
    updateDiffAndBudget(q, editor.value);
  }
});

$('#reset-code-btn').addEventListener('click', () => {
  const q = QUESTIONS.find((x) => x.id === activeQId);
  editor.value = q.originalCode;
  updateGutter();
  updateDiffAndBudget(q, editor.value);
  persistCurrentCode(false);
  toast(`Reset ${q.code} to starter code.`);
});

$('#save-btn').addEventListener('click', () => persistCurrentCode(true));

const confirmDialog = $('#confirm-submit-dialog');
$('#final-submit-btn').addEventListener('click', () => {
  persistCurrentCode(false);
  confirmDialog.showModal();
});

$('#confirm-submit-yes').addEventListener('click', () => {
  persistCurrentCode(false);
  updateState((s) => {
    if (activeUserId) s.participants[activeUserId].submittedAt = Date.now();
  });
  confirmDialog.close();
  toast('Solutions submitted successfully!');
  renderView();
});

// Live cross-tab sync + 1-second clock tick
subscribeState(() => renderView());
setInterval(() => {
  const state = loadState();
  const endedNow = checkAndFinalizeTimer(state);
  if (endedNow) {
    if (activeUserId) {
      // Final safety flush of current textarea into state before locking
      const val = editor.value;
      if (!viewContest.hidden && val) {
        updateState((s) => {
          const p = s.participants[activeUserId];
          if (p && !p.submittedAt) p.answers[activeQId] = val;
        });
      }
    }
    toast('Time is up! Contest ended.');
    renderView();
    return;
  }
  if (!headerTimer.hidden) {
    const rem = getRemainingMs(state.timer);
    headerTimer.textContent = formatHMS(rem);
    headerTimer.classList.toggle('is-warn', rem <= 10 * 60 * 1000 && state.timer.status === 'running');
    headerTimer.classList.toggle('is-ended', state.timer.status === 'ended');
  }
}, 1000);

renderView();
