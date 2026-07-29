/* ============================================================
   P2P Ledger — frontend application logic
   Pure JS, no build step. Talks to the Express/Mongo/Kafka
   backend built earlier via the /api/v1 REST endpoints.

   NOTE ON STATE PERSISTENCE:
   currentUser and pagination state live in plain JS variables,
   not localStorage. This file may render inside a chat preview
   sandbox where storage APIs are blocked, so it's avoided here.
   If you're running this from your own machine (VS Code /
   Live Server / just opening the file), localStorage works
   completely normally — feel free to swap it in yourself if you
   want the logged-in session to survive a page refresh.
   ============================================================ */

const API_BASE = 'http://localhost:5000/api/v1';

// ---- App state ----
let currentUser = null;      // { _id, name, email, balance }
let allUsers = [];           // cached list from GET /users
let historyPage = 1;
let historyTotalPages = 1;
let historyStatusFilter = '';
let pollTimer = null;

// ---- DOM refs ----
const screenSelect = document.getElementById('screen-select');
const screenDashboard = document.getElementById('screen-dashboard');
const userListEl = document.getElementById('user-list');
const btnNewAccount = document.getElementById('btn-new-account');
const formNewAccount = document.getElementById('form-new-account');
const btnCancelNew = document.getElementById('btn-cancel-new');
const newAccountError = document.getElementById('new-account-error');

const currentUserName = document.getElementById('current-user-name');
const btnLogout = document.getElementById('btn-logout');
const balanceValue = document.getElementById('balance-value');
const btnRefreshBalance = document.getElementById('btn-refresh-balance');

const formTransfer = document.getElementById('form-transfer');
const receiverSelect = document.getElementById('receiver');
const amountInput = document.getElementById('amount');
const currencySelect = document.getElementById('currency');
const remarksInput = document.getElementById('remarks');
const remarksCount = document.getElementById('remarks-count');
const transferError = document.getElementById('transfer-error');
const btnSend = document.getElementById('btn-send');

const filterStatus = document.getElementById('filter-status');
const ledgerList = document.getElementById('ledger-list');
const pageIndicator = document.getElementById('page-indicator');
const btnPrevPage = document.getElementById('btn-prev-page');
const btnNextPage = document.getElementById('btn-next-page');

// ============================================================
// API helper — every call goes through here so error handling
// and JSON parsing stay in one place.
// ============================================================
async function apiRequest(path, { method = 'GET', body, userId } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (userId) headers['x-mock-user-id'] = userId;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    // fetch() throws on network failure (backend down, CORS block, etc.)
    throw new Error('Could not reach the server. Is the backend running on localhost:5000?');
  }

  let json;
  try {
    json = await res.json();
  } catch {
    throw new Error(`Server returned an unreadable response (status ${res.status})`);
  }

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `Request failed (status ${res.status})`);
  }

  return json;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function formatAmount(value) {
  const num = parseFloat(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// ============================================================
// Screen 1 — Account picker
// ============================================================
async function loadUsers() {
  userListEl.innerHTML = '<p class="hint">loading accounts&hellip;</p>';
  try {
    const { data } = await apiRequest('/users');
    allUsers = data;
    renderUserList();
  } catch (err) {
    userListEl.innerHTML = `<p class="hint">could not load accounts &mdash; ${err.message}</p>`;
  }
}

function renderUserList() {
  if (allUsers.length === 0) {
    userListEl.innerHTML = '<p class="hint">no accounts yet &mdash; open one below.</p>';
    return;
  }

  userListEl.innerHTML = '';
  allUsers.forEach((user) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'user-row';
    row.innerHTML = `
      <span>
        <span class="user-row-name">${escapeHtml(user.name)}</span>
        <span class="user-row-email">${escapeHtml(user.email)}</span>
      </span>
      <span class="user-row-right">
        &#8377;${formatAmount(user.balance)}
        <span class="user-row-arrow">&rarr;</span>
      </span>
    `;
    row.addEventListener('click', () => selectUser(user));
    userListEl.appendChild(row);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

btnNewAccount.addEventListener('click', () => {
  formNewAccount.classList.remove('hidden');
  btnNewAccount.classList.add('hidden');
  document.getElementById('new-name').focus();
});

btnCancelNew.addEventListener('click', () => {
  formNewAccount.classList.add('hidden');
  btnNewAccount.classList.remove('hidden');
  formNewAccount.reset();
  newAccountError.classList.add('hidden');
});

formNewAccount.addEventListener('submit', async (e) => {
  e.preventDefault();
  newAccountError.classList.add('hidden');

  const name = document.getElementById('new-name').value.trim();
  const email = document.getElementById('new-email').value.trim();
  const balance = document.getElementById('new-balance').value;

  try {
    const { data } = await apiRequest('/users', { method: 'POST', body: { name, email, balance } });
    await loadUsers();
    formNewAccount.reset();
    formNewAccount.classList.add('hidden');
    btnNewAccount.classList.remove('hidden');
    showToast(`Account created for ${data.name}`, 'success');
    selectUser(data);
  } catch (err) {
    newAccountError.textContent = err.message;
    newAccountError.classList.remove('hidden');
  }
});

// ============================================================
// Transition between screens
// ============================================================
function selectUser(user) {
  currentUser = user;
  screenSelect.classList.add('hidden');
  screenDashboard.classList.remove('hidden');
  currentUserName.textContent = user.name;
  populateReceiverOptions();
  loadBalance();
  historyPage = 1;
  historyStatusFilter = '';
  filterStatus.value = '';
  loadHistory();
}

btnLogout.addEventListener('click', () => {
  stopPolling();
  currentUser = null;
  screenDashboard.classList.add('hidden');
  screenSelect.classList.remove('hidden');
  loadUsers(); // refresh in case balances changed
});

function populateReceiverOptions() {
  receiverSelect.innerHTML = '';
  allUsers
    .filter((u) => u._id !== currentUser._id)
    .forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u._id;
      opt.textContent = `${u.name} (${u.email})`;
      receiverSelect.appendChild(opt);
    });

  if (receiverSelect.options.length === 0) {
    const opt = document.createElement('option');
    opt.textContent = 'no other accounts yet';
    opt.disabled = true;
    receiverSelect.appendChild(opt);
  }
}

// ============================================================
// Balance
// ============================================================
async function loadBalance() {
  try {
    const { data } = await apiRequest('/users/me/balance', { userId: currentUser._id });
    balanceValue.textContent = formatAmount(data.balance);
    currentUser.balance = data.balance;
  } catch (err) {
    showToast(`Could not refresh balance: ${err.message}`, 'error');
  }
}

btnRefreshBalance.addEventListener('click', loadBalance);

// ============================================================
// Transfer
// ============================================================
remarksInput.addEventListener('input', () => {
  remarksCount.textContent = `${remarksInput.value.length}/50`;
});

formTransfer.addEventListener('submit', async (e) => {
  e.preventDefault();
  transferError.classList.add('hidden');

  const receiverId = receiverSelect.value;
  const amount = parseFloat(amountInput.value);
  const currency = currencySelect.value;
  const remarks = remarksInput.value.trim();

  if (!receiverId) {
    transferError.textContent = 'Choose someone to pay.';
    transferError.classList.remove('hidden');
    return;
  }
  if (!amount || amount <= 0) {
    transferError.textContent = 'Enter an amount greater than 0.';
    transferError.classList.remove('hidden');
    return;
  }

  // crypto.randomUUID() needs a secure context (https or localhost) —
  // true for local dev servers, but not for a bare file:// origin in
  // some browsers. Falls back to a timestamp+random key either way.
  const idempotencyKey = (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `key-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  btnSend.disabled = true;
  btnSend.textContent = 'sending…';

  try {
    const { data } = await apiRequest('/transactions', {
      method: 'POST',
      userId: currentUser._id,
      body: { receiverId, amount, currency, remarks, idempotencyKey },
    });

    showToast('Transfer submitted — processing…', 'info');
    formTransfer.reset();
    remarksCount.textContent = '0/50';
    currencySelect.value = 'INR';

    historyPage = 1;
    await loadHistory();
    watchTransaction(data._id);
  } catch (err) {
    transferError.textContent = err.message;
    transferError.classList.remove('hidden');
  } finally {
    btnSend.disabled = false;
    btnSend.textContent = 'send →';
  }
});

// Your backend processes transactions asynchronously via Kafka — the
// POST response is always PENDING. Poll briefly afterward so the UI
// reflects the real outcome (COMPLETED/FAILED) without a manual refresh.
function watchTransaction(transactionId) {
  stopPolling();
  let attempts = 0;
  const maxAttempts = 8;

  pollTimer = setInterval(async () => {
    attempts += 1;
    try {
      const { data } = await apiRequest(`/transactions?page=1&limit=10`, { userId: currentUser._id });
      const match = data.find((t) => t._id === transactionId);

      if (match && match.status !== 'PENDING' && match.status !== 'PROCESSING') {
        stopPolling();
        renderHistoryRows(data);
        loadBalance();
        showToast(
          match.status === 'COMPLETED' ? 'Transfer completed.' : `Transfer ${match.status.toLowerCase()}.`,
          match.status === 'COMPLETED' ? 'success' : 'error'
        );
        return;
      }
    } catch {
      // transient poll failure — just try again next tick
    }

    if (attempts >= maxAttempts) {
      stopPolling();
      showToast('Still processing — refresh the ledger in a moment.', 'info');
    }
  }, 1500);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

// ============================================================
// Transaction history
// ============================================================
filterStatus.addEventListener('change', () => {
  historyStatusFilter = filterStatus.value;
  historyPage = 1;
  loadHistory();
});

btnPrevPage.addEventListener('click', () => {
  if (historyPage > 1) {
    historyPage -= 1;
    loadHistory();
  }
});

btnNextPage.addEventListener('click', () => {
  if (historyPage < historyTotalPages) {
    historyPage += 1;
    loadHistory();
  }
});

async function loadHistory() {
  ledgerList.innerHTML = '<p class="hint">loading activity&hellip;</p>';
  try {
    let path = `/transactions?page=${historyPage}&limit=10`;
    if (historyStatusFilter) path += `&status=${historyStatusFilter}`;

    const { data, pagination } = await apiRequest(path, { userId: currentUser._id });
    historyTotalPages = pagination.totalPages || 1;
    pageIndicator.textContent = `page ${pagination.currentPage} of ${historyTotalPages}`;
    btnPrevPage.disabled = pagination.currentPage <= 1;
    btnNextPage.disabled = !pagination.hasNextPage;
    renderHistoryRows(data);
  } catch (err) {
    ledgerList.innerHTML = `<p class="hint">could not load activity &mdash; ${err.message}</p>`;
  }
}

function renderHistoryRows(transactions) {
  if (transactions.length === 0) {
    ledgerList.innerHTML = '<p class="hint">no activity yet — send your first transfer.</p>';
    return;
  }

  ledgerList.innerHTML = '';
  transactions.forEach((t) => {
    const isSender = t.senderId._id === currentUser._id;
    const counterparty = isSender ? t.receiverId : t.senderId;
    const direction = isSender ? 'out' : 'in';
    const arrow = isSender ? '&uarr;' : '&darr;';
    const sign = isSender ? '−' : '+';

    const row = document.createElement('div');
    row.className = 'ledger-row';
    row.innerHTML = `
      <div class="ledger-row-left">
        <span class="ledger-arrow ${direction}">${arrow}</span>
        <div class="ledger-meta">
          <div class="ledger-counterparty">${escapeHtml(counterparty.name)}</div>
          <div class="ledger-sub">${formatDate(t.createdAt)}${t.remarks ? ' · ' + escapeHtml(t.remarks) : ''}</div>
        </div>
      </div>
      <div class="ledger-row-right">
        <span class="ledger-amount ${direction}">${sign}${t.currency} ${formatAmount(t.amount)}</span>
        <span class="stamp-badge ${t.status.toLowerCase()}">${t.status}</span>
      </div>
    `;
    ledgerList.appendChild(row);
  });
}

// ============================================================
// Boot
// ============================================================
loadUsers();
