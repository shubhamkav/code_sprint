import {
<<<<<<< HEAD
  SESSION_USER_TOKEN_KEY,
  getRemainingMs,
=======
  PARTICIPANTS,
  QUESTIONS,
  SESSION_USER_KEY,
  loadState,
  updateState,
  subscribeState,
  getRemainingMs,
  checkAndFinalizeTimer,
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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
<<<<<<< HEAD
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
=======
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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

<<<<<<< HEAD
let userToken = sessionStorage.getItem(SESSION_USER_TOKEN_KEY) || '';
let snapshot = null; // Latest server state from /api/participant/state
let clockOffsetMs = 0; // serverNow - Date.now()
let eventSource = null;
let activeQId = null;
let showingDiff = false;
let autosaveTimer = null;
const localDrafts = new Map(); // Keep instant local edits before debounced server save
=======
let activeUserId = sessionStorage.getItem(SESSION_USER_KEY) || null;
let activeQId = QUESTIONS[0].id;
let showingDiff = false;
let autosaveTimer = null;
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012

// Elements
const viewLogin = $('#view-login');
const viewLobby = $('#view-lobby');
const viewContest = $('#view-contest');
const viewDone = $('#view-done');
const headerTimer = $('#header-timer');
const headerBadge = $('#header-user-badge');
<<<<<<< HEAD
const connBadge = $('#conn-badge');
=======
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
const logoutBtn = $('#logout-btn');
const loginError = $('#login-error');

const qTabs = $('#q-tabs');
const editor = $('#code-editor');
const gutter = $('#editor-gutter');
const editorWrap = $('#editor-wrap');
const diffWrap = $('#diff-wrap');
const diffBtn = $('#toggle-diff-btn');
const saveStatus = $('#save-status');

<<<<<<< HEAD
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
  if (userToken) headers.Authorization = `Bearer ${userToken}`;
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
  if (!userToken) return;
  eventSource = new EventSource(`/api/events?role=user&token=${encodeURIComponent(userToken)}`);
  eventSource.addEventListener('connected', () => setConnStatus('live'));
  eventSource.addEventListener('update', () => {
    refreshState();
  });
  eventSource.onerror = () => {
    setConnStatus('reconnecting');
  };
}

function clearSession(errorMsg = '') {
  clearTimeout(autosaveTimer);
  disconnectEvents();
  userToken = '';
  snapshot = null;
  localDrafts.clear();
  activeQId = null;
  sessionStorage.removeItem(SESSION_USER_TOKEN_KEY);
  if (errorMsg) {
    loginError.textContent = errorMsg;
    loginError.hidden = false;
  }
  renderView();
}

async function refreshState() {
  if (!userToken) return renderView();
  try {
    const { ok, status, data } = await apiFetch('/api/participant/state');
    if (status === 401) {
      clearSession('Session expired. Please sign in again.');
      return;
    }
    if (!ok || !data) return;
    snapshot = data;
    if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();

    if (!data.participant?.allowed) {
      clearSession(`Access for ${data.participant?.id || 'your ID'} is currently locked by Admin. Wait for Admin to allow your ID.`);
      return;
    }
    renderView();
  } catch {
    setConnStatus('reconnecting');
  }
=======
function getActiveParticipant(state) {
  return activeUserId ? state.participants[activeUserId] : null;
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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

<<<<<<< HEAD
function getEffectiveCode(q) {
  if (localDrafts.has(q.id)) return localDrafts.get(q.id);
  return snapshot?.participant?.answers?.[q.id] ?? q.originalCode;
}

function renderQuestionTabs() {
  const questions = snapshot?.questions || [];
  const answers = snapshot?.participant?.answers || {};
  qTabs.innerHTML = questions.map((q) => {
    const code = localDrafts.has(q.id) ? localDrafts.get(q.id) : answers[q.id];
    const hasSaved = code !== undefined && code !== q.originalCode;
=======
function renderQuestionTabs(pState) {
  qTabs.innerHTML = QUESTIONS.map((q) => {
    const hasSaved = pState.answers?.[q.id] !== undefined && pState.answers[q.id] !== q.originalCode;
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
    return `
      <button type="button" role="tab" class="q-tab ${hasSaved ? 'is-saved' : ''}" data-qid="${q.id}" aria-selected="${q.id === activeQId}">
        <span class="dot-saved" aria-hidden="true"></span>
        <span>${escapeHtml(q.code)}</span>
      </button>
    `;
  }).join('');

<<<<<<< HEAD
  const savedTotal = questions.filter((q) => {
    const code = localDrafts.has(q.id) ? localDrafts.get(q.id) : answers[q.id];
    return code !== undefined && code !== q.originalCode;
  }).length;
  $('#saved-count-label').textContent = `${savedTotal} / ${questions.length} Modified`;
}

function loadQuestion(qId, preserveTextarea = false) {
  const questions = snapshot?.questions || [];
  if (!questions.length) return;
  const q = questions.find((x) => x.id === qId) || questions[0];
  activeQId = q.id;
=======
  const savedTotal = QUESTIONS.filter((q) => pState.answers?.[q.id] !== undefined && pState.answers[q.id] !== q.originalCode).length;
  $('#saved-count-label').textContent = `${savedTotal} / ${QUESTIONS.length} Modified`;
}

function loadQuestion(qId, state, preserveTextarea = false) {
  activeQId = qId;
  const q = QUESTIONS.find((x) => x.id === qId) || QUESTIONS[0];
  const pState = getActiveParticipant(state);
  if (!pState) return;
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012

  $('#q-code').textContent = q.code;
  $('#q-diff').textContent = `${q.difficulty} · Max ${q.maxEdits} edits`;
  $('#q-title').textContent = q.title;
  $('#q-desc').textContent = q.description;
  $('#q-in').textContent = q.sampleInput;
  $('#q-out').textContent = q.expectedOutput;
  $('#q-filename').textContent = `${q.id.replace('-', '_')}.c`;

<<<<<<< HEAD
  if (!preserveTextarea) {
    editor.value = getEffectiveCode(q);
    updateGutter();
  }
  updateDiffAndBudget(q, editor.value);
  renderQuestionTabs();
}

async function saveQuestionCode(qId, code, showMsg = false) {
  if (!userToken || !snapshot || snapshot.timer.status !== 'running') return;
  const p = snapshot.participant;
  if (!p?.allowed || p.submittedAt) return;

  const { ok, status, data } = await apiFetch('/api/participant/save', {
    method: 'POST',
    body: JSON.stringify({ questionId: qId, code }),
  });

  if (status === 401) {
    clearSession('Session expired. Please sign in again.');
    return;
  }
  if (!ok) {
    if (showMsg) toast(data?.error || 'Could not save right now.');
    return;
  }

  snapshot.participant.answers[qId] = code;
  snapshot.participant.savedAt[qId] = data.savedAt;
  if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
  saveStatus.textContent = `Synced to server at ${new Date(data.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  renderQuestionTabs();
  if (showMsg) toast('Code saved to contest server.');
}

function updateTimerPill() {
  if (!snapshot) return;
  const rem = getRemainingMs(snapshot.timer, clockOffsetMs);
  headerTimer.textContent = formatHMS(rem);
  headerTimer.classList.remove('is-warn', 'is-ended');
  if (snapshot.timer.status === 'ended') headerTimer.classList.add('is-ended');
  else if (rem <= 10 * 60 * 1000 && snapshot.timer.status === 'running') headerTimer.classList.add('is-warn');
}

function renderView() {
  if (!userToken || !snapshot || !snapshot.participant?.allowed) {
=======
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
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
    viewLogin.hidden = false;
    viewLobby.hidden = true;
    viewContest.hidden = true;
    viewDone.hidden = true;
    headerTimer.hidden = true;
    headerBadge.hidden = true;
    logoutBtn.hidden = true;
    return;
  }

<<<<<<< HEAD
  const pState = snapshot.participant;
=======
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
  headerBadge.hidden = false;
  headerBadge.textContent = pState.name ? `${pState.id} · ${pState.name}` : pState.id;
  logoutBtn.hidden = false;
  headerTimer.hidden = false;
<<<<<<< HEAD
  updateTimerPill();

  // Ended or already submitted -> NO POINTS SHOWN!
  if (pState.submittedAt || snapshot.timer.status === 'ended') {
=======

  const rem = getRemainingMs(state.timer);
  headerTimer.textContent = formatHMS(rem);
  headerTimer.classList.remove('is-warn', 'is-ended');
  if (state.timer.status === 'ended') headerTimer.classList.add('is-ended');
  else if (rem <= 10 * 60 * 1000 && state.timer.status === 'running') headerTimer.classList.add('is-warn');

  // Ended or already submitted -> NO POINTS SHOWN!
  if (pState.submittedAt || state.timer.status === 'ended') {
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
    viewLogin.hidden = true;
    viewLobby.hidden = true;
    viewContest.hidden = true;
    viewDone.hidden = false;

<<<<<<< HEAD
    $('#done-badge').textContent =
      snapshot.timer.status === 'ended' && !pState.submittedAt
        ? 'TIME UP — AUTO-RECORDED'
        : 'SUBMISSION RECORDED';

    $('#done-summary-tbody').innerHTML = (snapshot.questions || []).map((q) => {
=======
    $('#done-badge').textContent = state.timer.status === 'ended' && !pState.submittedAt ? 'TIME UP — AUTO-RECORDED' : 'SUBMISSION RECORDED';
    $('#done-summary-tbody').innerHTML = QUESTIONS.map((q) => {
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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
<<<<<<< HEAD
  if (snapshot.timer.status === 'idle') {
=======
  if (state.timer.status === 'idle') {
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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

<<<<<<< HEAD
  const isPaused = snapshot.timer.status === 'paused';
=======
  const isPaused = state.timer.status === 'paused';
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
  $('#paused-banner').hidden = !isPaused;
  editor.disabled = isPaused;
  $('#save-btn').disabled = isPaused;
  $('#reset-code-btn').disabled = isPaused;
  $('#final-submit-btn').disabled = isPaused;

<<<<<<< HEAD
  const preserve = document.activeElement === editor || localDrafts.has(activeQId);
  loadQuestion(activeQId || snapshot.questions[0]?.id, preserve);
}

// Participant Login Handler (verified on server!)
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#part-id').value.trim();
  const code = $('#part-code').value.trim();
  const name = $('#part-name').value.trim();

  loginError.hidden = true;
  try {
    const { ok, data } = await apiFetch('/api/participant/login', {
      method: 'POST',
      body: JSON.stringify({ id, code, name }),
    });
    if (!ok) {
      loginError.textContent = data?.error || 'Sign-in failed. Make sure the CodeSprint server is running.';
      loginError.hidden = false;
      return;
    }

    userToken = data.token;
    snapshot = data.state;
    if (snapshot?.serverNow) clockOffsetMs = snapshot.serverNow - Date.now();
    sessionStorage.setItem(SESSION_USER_TOKEN_KEY, userToken);
    connectEvents();
    toast(`Welcome ${snapshot.participant.id}!`);
    renderView();
  } catch {
    loginError.textContent = 'Cannot reach the CodeSprint server. Make sure `node server.js` is running and you opened the server URL.';
    loginError.hidden = false;
  }
});

logoutBtn.addEventListener('click', async () => {
  try { await apiFetch('/api/participant/logout', { method: 'POST' }); } catch { /* ignore */ }
  clearSession('');
});

qTabs.addEventListener('click', async (e) => {
  const btn = e.target.closest('.q-tab');
  if (!btn || btn.dataset.qid === activeQId) return;
  clearTimeout(autosaveTimer);
  await saveQuestionCode(activeQId, editor.value, false);
=======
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
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
  showingDiff = false;
  editorWrap.hidden = false;
  diffWrap.hidden = true;
  diffBtn.setAttribute('aria-pressed', 'false');
  diffBtn.textContent = 'Inspect Diff';
<<<<<<< HEAD
  loadQuestion(btn.dataset.qid, false);
});

editor.addEventListener('input', () => {
  if (!snapshot || !activeQId) return;
  const q = snapshot.questions.find((x) => x.id === activeQId);
  if (!q) return;
  localDrafts.set(activeQId, editor.value);
  updateGutter();
  updateDiffAndBudget(q, editor.value);
  saveStatus.textContent = 'Syncing changes...';
  clearTimeout(autosaveTimer);
  const qIdSnap = activeQId;
  const valSnap = editor.value;
  autosaveTimer = setTimeout(() => saveQuestionCode(qIdSnap, valSnap, false), 400);
=======
  loadQuestion(btn.dataset.qid, loadState(), false);
});

editor.addEventListener('input', () => {
  updateGutter();
  const q = QUESTIONS.find((x) => x.id === activeQId);
  updateDiffAndBudget(q, editor.value);
  saveStatus.textContent = 'Unsaved changes...';
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => persistCurrentCode(false), 450);
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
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
<<<<<<< HEAD
  if (showingDiff && snapshot) {
    const q = snapshot.questions.find((x) => x.id === activeQId);
    if (q) updateDiffAndBudget(q, editor.value);
  }
});

$('#reset-code-btn').addEventListener('click', async () => {
  const q = snapshot?.questions?.find((x) => x.id === activeQId);
  if (!q) return;
  editor.value = q.originalCode;
  localDrafts.set(q.id, q.originalCode);
  updateGutter();
  updateDiffAndBudget(q, editor.value);
  await saveQuestionCode(q.id, q.originalCode, false);
  toast(`Reset ${q.code} to starter code.`);
});

$('#save-btn').addEventListener('click', () => {
  clearTimeout(autosaveTimer);
  saveQuestionCode(activeQId, editor.value, true);
});

const confirmDialog = $('#confirm-submit-dialog');
$('#final-submit-btn').addEventListener('click', () => confirmDialog.showModal());

$('#confirm-submit-yes').addEventListener('click', async () => {
  clearTimeout(autosaveTimer);
  const answers = {};
  for (const [qId, code] of localDrafts.entries()) answers[qId] = code;
  if (activeQId && !viewContest.hidden) answers[activeQId] = editor.value;

  const { ok, data } = await apiFetch('/api/participant/submit', {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
  confirmDialog.close();
  if (!ok) {
    toast(data?.error || 'Submission failed — check connection.');
    return;
  }
  snapshot = data;
  toast('Solutions submitted to Admin Portal!');
  renderView();
});

// 1-second local countdown tick (synced to server clockOffsetMs)
setInterval(() => {
  if (!snapshot) return;
  updateTimerPill();
  if (snapshot.timer.status === 'running' && getRemainingMs(snapshot.timer, clockOffsetMs) === 0) {
    // Flush current draft inside server's 3-second end grace window, then refresh
    if (activeQId && !viewContest.hidden) {
      saveQuestionCode(activeQId, editor.value, false).finally(() => refreshState());
    } else {
      refreshState();
    }
  }
}, 1000);

// Fallback gentle poll every 15s in case a mobile browser suspends SSE silently
setInterval(() => {
  if (userToken) refreshState();
}, 15_000);

// Restore session on page reload
if (userToken) {
  connectEvents();
  refreshState();
} else {
  renderView();
}
=======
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
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
