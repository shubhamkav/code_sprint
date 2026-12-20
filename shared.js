// ==========================================================================
<<<<<<< HEAD
// CodeSprint — TechYug'26 Shared Constants, Questions, Diff & Scoring Engine
// (Isomorphic: used by both Node.js server.js and Browser ES modules)
// ==========================================================================

export const SESSION_USER_TOKEN_KEY = 'codesprint_ty26_user_token_v3';
export const SESSION_ADMIN_TOKEN_KEY = 'codesprint_ty26_admin_token_v3';
=======
// CodeSprint — TechYug'26 Shared State, Credentials, Questions & Sync
// ==========================================================================

export const STORAGE_KEY = 'codesprint_ty26_portal_state_v2';
export const SESSION_USER_KEY = 'codesprint_ty26_active_user_v2';
export const SESSION_ADMIN_KEY = 'codesprint_ty26_active_admin_v2';
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
export const CONTEST_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours

export const ADMIN_CREDENTIALS = {
  id: 'shubhamkarn',
  password: 'shubhamkarn',
};

// 11 Individual Participants with Unique ID & Access Code (no ambiguous O/0 or l/1)
export const PARTICIPANTS = [
  { num: 1,  id: 'CS26-P01', code: 'SPR7-K2M4', label: 'Participant 01' },
  { num: 2,  id: 'CS26-P02', code: 'BUG4-X9N2', label: 'Participant 02' },
  { num: 3,  id: 'CS26-P03', code: 'DBG8-Q3P6', label: 'Participant 03' },
  { num: 4,  id: 'CS26-P04', code: 'PTR5-W7R3', label: 'Participant 04' },
  { num: 5,  id: 'CS26-P05', code: 'MEM2-T8K5', label: 'Participant 05' },
  { num: 6,  id: 'CS26-P06', code: 'ARR9-V4H7', label: 'Participant 06' },
  { num: 7,  id: 'CS26-P07', code: 'REC6-M2F9', label: 'Participant 07' },
  { num: 8,  id: 'CS26-P08', code: 'GCC3-N6D8', label: 'Participant 08' },
  { num: 9,  id: 'CS26-P09', code: 'HEX7-B5J2', label: 'Participant 09' },
  { num: 10, id: 'CS26-P10', code: 'STK4-Y8C6', label: 'Participant 10' },
  { num: 11, id: 'CS26-P11', code: 'BIT8-Z3L5', label: 'Participant 11' },
];

// 6 Progressive C Debugging Questions (100 points each = 600 total)
export const QUESTIONS = [
  {
    id: 'code-1',
    code: 'Code 1',
    difficulty: 'Easy',
    tier: 'easy',
    points: 100,
    maxEdits: 2,
    title: 'Array Sum Off-by-One',
    sampleInput: '5\n10 20 30 40 50',
    expectedOutput: '150',
    description:
      'Compute and print the exact sum of the N elements in the array. Fix the uninitialized accumulator and loop upper bound within 2 modified lines.',
    originalCode: `#include <stdio.h>

int main(void) {
    int n, sum;
    int arr[] = {10, 20, 30, 40, 50};
    n = 5;
    for (int i = 0; i <= n; i++) {
        sum += arr[i];
    }
    printf("%d\\n", sum);
    return 0;
}`,
    checks: [
      { id: 'init-sum', label: 'Initialize sum = 0', regex: /\bsum\s*=\s*0\b/ },
      { id: 'loop-bound', label: 'Fix loop bound i < n', regex: /i\s*<\s*n\b/ },
    ],
  },
  {
    id: 'code-2',
    code: 'Code 2',
    difficulty: 'Easy–Moderate',
    tier: 'easy-mod',
    points: 100,
    maxEdits: 3,
    title: 'Palindrome String Checker',
    sampleInput: 'racecar',
    expectedOutput: 'YES',
    description:
      'Check whether the input string reads the same forward and backward. Fix the right index initialization, equality check, and loop condition within 3 lines.',
    originalCode: `#include <stdio.h>
#include <string.h>

int is_palindrome(const char *s) {
    int left = 0;
    int right = strlen(s);
    while (left <= right) {
        if (s[left] = s[right]) {
            return 0;
        }
        left++;
        right--;
    }
    return 1;
}

int main(void) {
    printf("%s\\n", is_palindrome("racecar") ? "YES" : "NO");
    return 0;
}`,
    checks: [
      { id: 'right-index', label: 'right = strlen(s) - 1', regex: /right\s*=\s*(?:\(int\)\s*)?strlen\s*\(\s*s\s*\)\s*-\s*1/ },
      { id: 'mismatch-cond', label: 'if (s[left] != s[right])', regex: /if\s*\(\s*s\[\s*left\s*\]\s*!=\s*s\[\s*right\s*\]\s*\)/ },
      { id: 'loop-cond', label: 'while (left < right)', regex: /while\s*\(\s*left\s*<\s*right\s*\)/ },
    ],
  },
  {
    id: 'code-3',
    code: 'Code 3',
    difficulty: 'Moderate',
    tier: 'mod',
    points: 100,
    maxEdits: 3,
    title: 'Binary Search Bounds & Midpoint',
    sampleInput: 'arr={2,5,8,12,16,23}, target=16',
    expectedOutput: '4',
    description:
      'Return the 0-based index of target in a sorted array, or -1 if missing. Fix the loop condition, overflow-safe midpoint, and upper bound update within 3 lines.',
    originalCode: `#include <stdio.h>

int binary_search(int arr[], int n, int target) {
    int low = 0, high = n - 1;
    while (low < high) {
        int mid = (low + high) / 2;
        if (arr[mid] == target) return mid;
        else if (arr[mid] < target) low = mid + 1;
        else high = mid + 1;
    }
    return -1;
}

int main(void) {
    int arr[] = {2, 5, 8, 12, 16, 23};
    printf("%d\\n", binary_search(arr, 6, 16));
    return 0;
}`,
    checks: [
      { id: 'while-le', label: 'while (low <= high)', regex: /while\s*\(\s*low\s*<=\s*high\s*\)/ },
      { id: 'safe-mid', label: 'mid = low + (high - low) / 2', regex: /low\s*\+\s*\(\s*high\s*-\s*low\s*\)\s*\/\s*2/ },
      { id: 'high-update', label: 'high = mid - 1', regex: /high\s*=\s*mid\s*-\s*1/ },
    ],
  },
  {
    id: 'code-4',
    code: 'Code 4',
    difficulty: 'Moderate–Hard',
    tier: 'mod-hard',
    points: 100,
    maxEdits: 3,
    title: 'Modular Fast Exponentiation',
    sampleInput: 'base=3, exp=13, mod=1000',
    expectedOutput: '323',
    description:
      'Compute (base^exp) % mod using recursion in O(log exp) time. Fix the base case, squaring modulo reduction, and odd-exponent branch within 3 lines.',
    originalCode: `#include <stdio.h>

long long mod_pow(long long base, long long exp, long long mod) {
    if (exp == 0) return 0;
    long long half = mod_pow(base, exp / 2, mod);
    long long res = (half * half);
    if (exp % 2 == 0)
        res = (res * base) % mod;
    return res;
}

int main(void) {
    printf("%lld\\n", mod_pow(3, 13, 1000));
    return 0;
}`,
    checks: [
      { id: 'base-case', label: 'Return 1 when exp == 0', regex: /if\s*\(\s*exp\s*==\s*0\s*\)\s*return\s+1(?:\s*%\s*mod)?\s*;/ },
      { id: 'square-mod', label: 'res = (half * half) % mod;', regex: /res\s*=\s*\(\s*half\s*\*\s*half\s*\)\s*%\s*mod\s*;/ },
      { id: 'odd-check', label: 'if (exp % 2 == 1)', regex: /if\s*\(\s*exp\s*%\s*2\s*==\s*1\s*\)/ },
    ],
  },
  {
    id: 'code-5',
    code: 'Code 5',
    difficulty: 'Hard',
    tier: 'hard',
    points: 100,
    maxEdits: 2,
    title: '0/1 Knapsack DP Transition',
    sampleInput: 'W=50, wt={10,20,30}, val={60,100,120}',
    expectedOutput: '220',
    description:
      'Find the maximum value achievable with capacity W using each item at most once. Fix the reverse DP loop direction and item value transition within 2 lines.',
    originalCode: `#include <stdio.h>

int knapsack(int W, int wt[], int val[], int n) {
    int dp[101] = {0};
    for (int i = 0; i < n; i++) {
        for (int w = wt[i]; w <= W; w++) {
            int take = dp[w - wt[i]] + wt[i];
            if (take > dp[w]) dp[w] = take;
        }
    }
    return dp[W];
}

int main(void) {
    int wt[] = {10, 20, 30}, val[] = {60, 100, 120};
    printf("%d\\n", knapsack(50, wt, val, 3));
    return 0;
}`,
    checks: [
      { id: 'rev-loop', label: 'Iterate w from W down to wt[i]', regex: /for\s*\(\s*int\s+w\s*=\s*W\s*;\s*w\s*>=\s*wt\[i\]\s*;\s*w--\s*\)/ },
      { id: 'take-val', label: 'Add val[i] in transition', regex: /dp\[\s*w\s*-\s*wt\[i\]\s*\]\s*\+\s*val\[i\]/ },
    ],
  },
  {
    id: 'code-6',
    code: 'Code 6',
    difficulty: 'Hard / Expert',
    tier: 'expert',
    points: 100,
    maxEdits: 2,
    title: 'In-Place Matrix Transpose',
    sampleInput: '3x3 matrix [[1,2,3],[4,5,6],[7,8,9]]',
    expectedOutput: '1 4 7',
    description:
      'Transpose a square matrix in place using pointer-based swap. Fix the inner loop starting index and pass addresses to swap within 2 lines.',
    originalCode: `#include <stdio.h>

void swap(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

void transpose(int n, int m[n][n]) {
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            swap(m[i][j], m[j][i]);
        }
    }
}

int main(void) {
    int m[3][3] = {{1,2,3},{4,5,6},{7,8,9}};
    transpose(3, m);
    printf("%d %d %d\\n", m[0][0], m[0][1], m[0][2]);
    return 0;
}`,
    checks: [
      { id: 'upper-tri', label: 'for (int j = i + 1; j < n; j++)', regex: /for\s*\(\s*int\s+j\s*=\s*i\s*\+\s*1\s*;\s*j\s*<\s*n\s*;\s*j\+\+\s*\)/ },
      { id: 'pass-addr', label: 'swap(&m[i][j], &m[j][i]);', regex: /swap\s*\(\s*&m\[\s*i\s*\]\[\s*j\s*\]\s*,\s*&m\[\s*j\s*\]\[\s*i\s*\]\s*\)/ },
    ],
  },
];

<<<<<<< HEAD
// Public question shape sent to participants (no grading regexes exposed!)
export const PUBLIC_QUESTIONS = QUESTIONS.map(({ checks, points, ...rest }) => rest);

/* ==========================================================================
   Shared Helpers
=======
/* ==========================================================================
   Utilities & Real-Time Cross-Tab Sync
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
   ========================================================================== */
export const escapeHtml = (str) =>
  String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export function formatHMS(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

<<<<<<< HEAD
export function getRemainingMs(timer, clockOffsetMs = 0) {
  if (!timer) return CONTEST_DURATION_MS;
  const now = Date.now() + clockOffsetMs;
  if (timer.status === 'running' && timer.endsAt) {
    return Math.max(0, timer.endsAt - now);
=======
function createInitialState() {
  const participants = {};
  for (const p of PARTICIPANTS) {
    participants[p.id] = {
      id: p.id,
      allowed: false,
      name: '',
      loggedInAt: null,
      submittedAt: null,
      answers: {}, // { 'code-1': '...c code...' }
      savedAt: {}, // { 'code-1': timestamp }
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
    updatedAt: Date.now(),
  };
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('codesprint_ty26_sync') : null;

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    return {
      timer: { ...base.timer, ...(parsed.timer || {}) },
      participants: Object.fromEntries(
        PARTICIPANTS.map((p) => [
          p.id,
          { ...base.participants[p.id], ...(parsed.participants?.[p.id] || {}) },
        ])
      ),
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(nextState) {
  const finalized = { ...nextState, updatedAt: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(finalized));
  } catch { /* ignore quota */ }
  channel?.postMessage({ type: 'state-updated', at: finalized.updatedAt });
  return finalized;
}

export function updateState(mutator) {
  const state = loadState();
  mutator(state);
  return saveState(state);
}

export function resetAllState() {
  return saveState(createInitialState());
}

export function subscribeState(callback) {
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) callback(loadState());
  };
  const onMsg = () => callback(loadState());
  window.addEventListener('storage', onStorage);
  channel?.addEventListener('message', onMsg);
  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.removeEventListener('message', onMsg);
  };
}

export function getRemainingMs(timer) {
  if (!timer) return CONTEST_DURATION_MS;
  if (timer.status === 'running' && timer.endsAt) {
    return Math.max(0, timer.endsAt - Date.now());
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
  }
  if (timer.status === 'ended') return 0;
  return Math.max(0, timer.remainingMs ?? CONTEST_DURATION_MS);
}

<<<<<<< HEAD
/* ==========================================================================
   Line Diff & Scoring Engine
=======
export function checkAndFinalizeTimer(state) {
  if (state.timer.status === 'running' && state.timer.endsAt && Date.now() >= state.timer.endsAt) {
    state.timer.status = 'ended';
    state.timer.remainingMs = 0;
    state.timer.endedAt = state.timer.endsAt;
    saveState(state);
    return true;
  }
  return false;
}

/* ==========================================================================
   Line Diff & Scoring Engine (Used in User Diff Counter & Admin Results)
>>>>>>> 8719d0cd67e07ea66774d87e32cc51f362609012
   ========================================================================== */
export function computeLineDiff(origText, currText) {
  const a = String(origText ?? '').replace(/\r\n/g, '\n').split('\n');
  const b = String(currText ?? '').replace(/\r\n/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', line: a[i], ln: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'del', line: a[i], ln: i + 1 });
      i++;
    } else {
      ops.push({ type: 'add', line: b[j], ln: j + 1 });
      j++;
    }
  }
  while (i < m) ops.push({ type: 'del', line: a[i], ln: i++ + 1 });
  while (j < n) ops.push({ type: 'add', line: b[j], ln: j++ + 1 });

  let modifiedCount = 0;
  let k = 0;
  while (k < ops.length) {
    if (ops[k].type === 'same') { k++; continue; }
    let dels = 0;
    let adds = 0;
    while (k < ops.length && ops[k].type !== 'same') {
      if (ops[k].type === 'del') dels++;
      else adds++;
      k++;
    }
    modifiedCount += Math.max(dels, adds);
  }
  return { ops, modifiedCount };
}

export function checkSyntaxHygiene(code) {
  let brace = 0, paren = 0, bracket = 0, inStr = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === '"' && code[i - 1] !== '\\') inStr = !inStr;
    if (inStr) continue;
    if (ch === '{') brace++;
    else if (ch === '}') brace--;
    else if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    if (brace < 0 || paren < 0 || bracket < 0) return false;
  }
  return !inStr && brace === 0 && paren === 0 && bracket === 0;
}

export function evaluateParticipant(pState, timer) {
  let totalPoints = 0;
  let solvedCount = 0;
  let totalEdits = 0;
  let savedCount = 0;

  const details = QUESTIONS.map((q) => {
    const submittedCode = pState.answers?.[q.id];
    if (submittedCode === undefined) {
      return {
        id: q.id,
        code: q.code,
        title: q.title,
        points: 0,
        maxPoints: q.points,
        edits: 0,
        maxEdits: q.maxEdits,
        status: 'Unattempted',
        passedChecks: 0,
        totalChecks: q.checks.length,
        syntaxOk: true,
        submitted: '',
      };
    }

    const { modifiedCount } = computeLineDiff(q.originalCode, submittedCode);
    if (modifiedCount > 0) savedCount++;
    totalEdits += modifiedCount;

    const syntaxOk = checkSyntaxHygiene(submittedCode);
    const passedChecks = q.checks.filter((c) => c.regex.test(submittedCode)).length;
    const allPassed = syntaxOk && passedChecks === q.checks.length;

    let points = 0;
    let status = 'Wrong Answer';
    if (!syntaxOk) {
      status = 'Compile Error';
    } else if (modifiedCount === 0) {
      status = 'Unmodified';
    } else if (allPassed && modifiedCount <= q.maxEdits) {
      points = q.points;
      solvedCount++;
      status = 'AC (Compliant)';
    } else if (allPassed && modifiedCount > q.maxEdits) {
      points = Math.round(q.points * 0.5);
      status = 'Over Edit Limit';
    }

    totalPoints += points;
    return {
      id: q.id,
      code: q.code,
      title: q.title,
      points,
      maxPoints: q.points,
      edits: modifiedCount,
      maxEdits: q.maxEdits,
      status,
      passedChecks,
      totalChecks: q.checks.length,
      syntaxOk,
      submitted: submittedCode,
    };
  });

  let durationSec = null;
  if (timer?.startedAt && pState.submittedAt) {
    durationSec = Math.max(0, Math.round((pState.submittedAt - timer.startedAt) / 1000));
  } else if (timer?.startedAt && timer?.endedAt && (savedCount > 0 || pState.loggedInAt)) {
    durationSec = Math.max(0, Math.round((timer.endedAt - timer.startedAt) / 1000));
  }

  return {
    totalPoints,
    maxTotalPoints: QUESTIONS.reduce((sum, q) => sum + q.points, 0),
    solvedCount,
    savedCount,
    totalEdits,
    durationSec,
    details,
  };
}
