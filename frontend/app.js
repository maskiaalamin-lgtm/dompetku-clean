const STORAGE_KEYS = {
  AUTH_SESSION: "dompetku_auth_session_v1",
  LOCAL_USERS: "dompetku_local_users_v1",
  LOCAL_TX_PREFIX: "dompetku_user_tx_",
};

const API_BASE_URL =
  window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8000"
    : "https://NAMA-BACKEND-ANDA.onrender.com";

const state = {
  transactions: [],
  useApi: false,
  apiUrl: DEFAULT_API_URL,
  authMode: "login",
  token: null,
  user: null,
  period: "day",
  anchorDate: "",
  selectedBucketKey: null,
  filterType: "all",
  chartInstance: null,
};

const els = {
  authSection: document.getElementById("authSection"),
  appWorkspace: document.getElementById("appWorkspace"),
  tabLogin: document.getElementById("tabLogin"),
  tabRegister: document.getElementById("tabRegister"),
  authForm: document.getElementById("authForm"),
  nameFieldGroup: document.getElementById("nameFieldGroup"),
  authName: document.getElementById("authName"),
  authEmail: document.getElementById("authEmail"),
  authPassword: document.getElementById("authPassword"),
  authError: document.getElementById("authError"),
  authSubmitBtn: document.getElementById("authSubmitBtn"),
  userChip: document.getElementById("userChip"),
  logoutBtn: document.getElementById("logoutBtn"),
  periodTabs: Array.from(document.querySelectorAll(".period-tab")),
  prevPeriodBtn: document.getElementById("prevPeriodBtn"),
  nextPeriodBtn: document.getElementById("nextPeriodBtn"),
  todayPeriodBtn: document.getElementById("todayPeriodBtn"),
  anchorDateInput: document.getElementById("anchorDateInput"),
  periodLabelBanner: document.getElementById("periodLabelBanner"),
  balanceValue: document.getElementById("balanceValue"),
  incomeValue: document.getElementById("incomeValue"),
  expenseValue: document.getElementById("expenseValue"),
  transactionForm: document.getElementById("transactionForm"),
  titleInput: document.getElementById("titleInput"),
  amountInput: document.getElementById("amountInput"),
  typeInput: document.getElementById("typeInput"),
  categoryInput: document.getElementById("categoryInput"),
  dateInput: document.getElementById("dateInput"),
  noteInput: document.getElementById("noteInput"),
  recapSection: document.getElementById("recapSection"),
  recapTitle: document.getElementById("recapTitle"),
  recapTableBody: document.getElementById("recapTableBody"),
  resetBucketFilterBtn: document.getElementById("resetBucketFilterBtn"),
  detailTableTitle: document.getElementById("detailTableTitle"),
  tableBody: document.getElementById("transactionTableBody"),
  filterType: document.getElementById("filterType"),
  scrollTopTableBtn: document.getElementById("scrollTopTableBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  printPdfBtn: document.getElementById("printPdfBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  storageBadge: document.getElementById("storageBadge"),
  chartCanvas: document.getElementById("financeChart"),
};

function normalizeTxType(rawType) {
  const val = String(rawType || "").trim().toLowerCase();
  if (val === "income" || val === "pemasukan" || val === "+") return "income";
  if (val === "expense" || val === "pengeluaran" || val === "-") return "expense";
  return val;
}

function formatRupiah(amount) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text ?? "");
  return div.innerHTML;
}

function formatDateSafe(rawDate) {
  if (!rawDate) return "-";
  return String(rawDate).slice(0, 10) || "-";
}

function parseIsoDateLocal(isoStr) {
  const clean = formatDateSafe(isoStr);
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

function toIsoDateLocal(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
  const dd = String(dateObj.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getTodayString() {
  return toIsoDateLocal(new Date());
}

function setDefaultDates() {
  const today = getTodayString();
  if (!state.anchorDate) {
    state.anchorDate = today;
  }
  if (els.anchorDateInput) {
    els.anchorDateInput.value = state.anchorDate;
  }
  if (els.dateInput && !els.dateInput.value) {
    els.dateInput.value = today;
  }
}

function getWeekRange(anchorIso) {
  const base = parseIsoDateLocal(anchorIso);
  const dayOfWeek = base.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const start = new Date(base);
  start.setDate(base.getDate() + diffToMonday);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  return {
    startIso: toIsoDateLocal(start),
    endIso: toIsoDateLocal(end),
  };
}

function getMonthRange(anchorIso) {
  const d = parseIsoDateLocal(anchorIso);
  const start = new Date(d.getFullYear(), d.getMonth(), 1, 12, 0, 0);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12, 0, 0);
  return {
    startIso: toIsoDateLocal(start),
    endIso: toIsoDateLocal(end),
    monthLabel: d.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
  };
}

function getYearRange(anchorIso) {
  const d = parseIsoDateLocal(anchorIso);
  const year = d.getFullYear();
  return {
    startIso: `${year}-01-01`,
    endIso: `${year}-12-31`,
    yearLabel: String(year),
  };
}

function getBucketKeyForTransaction(tx) {
  const iso = formatDateSafe(tx.transaction_date || tx.date);
  if (iso === "-") return "unknown";

  if (state.period === "week") {
    return iso;
  }
  if (state.period === "month") {
    const { startIso, endIso } = getWeekRange(iso);
    return `${startIso} s/d ${endIso}`;
  }
  if (state.period === "year") {
    return iso.slice(0, 7);
  }
  return iso;
}

function getBucketLabel(key) {
  if (state.period === "month") {
    return `Minggu (${key})`;
  }
  if (state.period === "year" && /^\d{4}-\d{2}$/.test(key)) {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(y, m - 1, 1, 12, 0, 0);
    return d.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  }
  if (state.period === "week" && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const d = parseIsoDateLocal(key);
    return d.toLocaleDateString("id-ID", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return key;
}

function getPeriodFilteredTransactions() {
  const anchor = state.anchorDate || getTodayString();

  return state.transactions.filter((item) => {
    const iso = formatDateSafe(item.transaction_date || item.date);
    if (iso === "-") return false;

    if (state.period === "day") {
      return iso === anchor;
    }
    if (state.period === "week") {
      const { startIso, endIso } = getWeekRange(anchor);
      return iso >= startIso && iso <= endIso;
    }
    if (state.period === "month") {
      const { startIso, endIso } = getMonthRange(anchor);
      return iso >= startIso && iso <= endIso;
    }
    if (state.period === "year") {
      const { yearLabel } = getYearRange(anchor);
      return iso.startsWith(`${yearLabel}-`);
    }
    return true;
  });
}

function getVisibleTransactions() {
  const byPeriod = getPeriodFilteredTransactions();
  const byBucket = state.selectedBucketKey
    ? byPeriod.filter((item) => getBucketKeyForTransaction(item) === state.selectedBucketKey)
    : byPeriod;

  return byBucket.filter((item) => {
    if (state.filterType === "all") return true;
    return normalizeTxType(item.type) === normalizeTxType(state.filterType);
  });
}

function getTotals(list = getPeriodFilteredTransactions()) {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const item of list) {
    const amt = Number(item.amount) || 0;
    const txType = normalizeTxType(item.type);
    if (txType === "income") totalIncome += amt;
    else if (txType === "expense") totalExpense += amt;
  }

  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
  };
}

function shiftPeriod(direction) {
  const d = parseIsoDateLocal(state.anchorDate || getTodayString());

  if (state.period === "day") {
    d.setDate(d.getDate() + direction);
  } else if (state.period === "week") {
    d.setDate(d.getDate() + direction * 7);
  } else if (state.period === "month") {
    d.setMonth(d.getMonth() + direction);
  } else if (state.period === "year") {
    d.setFullYear(d.getFullYear() + direction);
  }

  state.anchorDate = toIsoDateLocal(d);
  state.selectedBucketKey = null;
  if (els.anchorDateInput) {
    els.anchorDateInput.value = state.anchorDate;
  }
  renderAll();
}

function renderPeriodBanner() {
  if (!els.periodLabelBanner) return;
  const anchor = state.anchorDate || getTodayString();

  if (state.period === "day") {
    const d = parseIsoDateLocal(anchor);
    const label = d.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    els.periodLabelBanner.textContent = `Tampilan Per Hari — ${label}`;
  } else if (state.period === "week") {
    const { startIso, endIso } = getWeekRange(anchor);
    els.periodLabelBanner.textContent = `Tampilan Per Minggu — ${startIso} s/d ${endIso} (Senin–Minggu)`;
  } else if (state.period === "month") {
    const { monthLabel } = getMonthRange(anchor);
    els.periodLabelBanner.textContent = `Tampilan Per Bulan — ${monthLabel} (dirangkum per minggu)`;
  } else if (state.period === "year") {
    const { yearLabel } = getYearRange(anchor);
    els.periodLabelBanner.textContent = `Tampilan Per Tahun — Tahun ${yearLabel} (dirangkum per bulan)`;
  }
}

function syncStorageBadge() {
  if (!els.storageBadge) return;
  els.storageBadge.textContent =
    state.useApi && state.apiUrl ? "Mode: Backend & Database" : "Mode: Browser Lokal";
}

function setAuthError(msg = "") {
  if (!els.authError) return;
  if (!msg) {
    els.authError.textContent = "";
    els.authError.classList.add("hidden");
  } else {
    els.authError.textContent = msg;
    els.authError.classList.remove("hidden");
  }
}

function switchAuthMode(mode) {
  state.authMode = mode === "register" ? "register" : "login";
  setAuthError("");

  const isRegister = state.authMode === "register";
  if (els.tabLogin) els.tabLogin.classList.toggle("active", !isRegister);
  if (els.tabRegister) els.tabRegister.classList.toggle("active", isRegister);
  if (els.nameFieldGroup) els.nameFieldGroup.classList.toggle("hidden", !isRegister);
  if (els.authName) els.authName.required = isRegister;
  if (els.authSubmitBtn) {
    els.authSubmitBtn.textContent = isRegister ? "Daftar & Masuk" : "Masuk ke Akun";
  }
}

function saveSession(session) {
  localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
}

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getLocalUsers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_USERS);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function setLocalUsers(list) {
  localStorage.setItem(STORAGE_KEYS.LOCAL_USERS, JSON.stringify(list));
}

function getUserStorageKey() {
  const uid = state.user?.id || state.user?.email || "guest";
  return `${STORAGE_KEYS.LOCAL_TX_PREFIX}${encodeURIComponent(String(uid).toLowerCase())}`;
}

function getLocalTransactions() {
  try {
    const raw = localStorage.getItem(getUserStorageKey());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function setLocalTransactions(list) {
  localStorage.setItem(getUserStorageKey(), JSON.stringify(list));
}

function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  return headers;
}

async function detectBackendMode() {
  if (!state.apiUrl) {
    state.useApi = false;
    syncStorageBadge();
    return;
  }

  try {
    const res = await fetch(`${state.apiUrl}/config`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cfg = await res.json();
    state.useApi = cfg.storage_mode === "api";
  } catch (err) {
    console.warn("Backend tidak terjangkau, memakai mode browser lokal:", err);
    state.useApi = false;
  }
  syncStorageBadge();
}

function renderAuthGate() {
  const isLoggedIn = Boolean(state.user);
  if (els.authSection) els.authSection.classList.toggle("hidden", isLoggedIn);
  if (els.appWorkspace) els.appWorkspace.classList.toggle("hidden", !isLoggedIn);
  if (els.userChip) els.userChip.classList.toggle("hidden", !isLoggedIn);
  if (els.logoutBtn) els.logoutBtn.classList.toggle("hidden", !isLoggedIn);

  if (isLoggedIn && els.userChip) {
    els.userChip.textContent = `Akun: ${state.user.name}`;
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  setAuthError("");

  const email = (els.authEmail?.value || "").trim().toLowerCase();
  const password = els.authPassword?.value || "";
  const name = (els.authName?.value || "").trim();

  if (!email || !password) {
    setAuthError("Email dan password wajib diisi.");
    return;
  }

  if (state.useApi && state.apiUrl) {
    const endpoint = state.authMode === "register" ? "/auth/register" : "/auth/login";
    const body =
      state.authMode === "register"
        ? { name: name || email.split("@")[0], email, password }
        : { email, password };

    try {
      const res = await fetch(`${state.apiUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.detail || "Autentikasi gagal.");
        return;
      }

      state.token = data.access_token;
      state.user = data.user;
      saveSession({ mode: "api", token: state.token, user: state.user });
      if (els.authPassword) els.authPassword.value = "";
      renderAuthGate();
      await fetchTransactions();
      return;
    } catch {
      setAuthError("Tidak dapat terhubung ke server backend.");
      return;
    }
  }

  const users = getLocalUsers();
  if (state.authMode === "register") {
    if (password.length < 6) {
      setAuthError("Password minimal 6 karakter.");
      return;
    }
    if (users.some((u) => u.email === email)) {
      setAuthError("Email sudah terdaftar di browser ini.");
      return;
    }
    const newUser = {
      id: `local_${Date.now()}`,
      name: name || email.split("@")[0],
      email,
      password,
    };
    users.push(newUser);
    setLocalUsers(users);
    state.user = { id: newUser.id, name: newUser.name, email: newUser.email };
    state.token = null;
    saveSession({ mode: "local", user: state.user });
  } else {
    const found = users.find((u) => u.email === email && u.password === password);
    if (!found) {
      setAuthError("Email atau password lokal tidak cocok. Silakan daftar jika belum punya akun.");
      return;
    }
    state.user = { id: found.id, name: found.name, email: found.email };
    state.token = null;
    saveSession({ mode: "local", user: state.user });
  }

  if (els.authPassword) els.authPassword.value = "";
  renderAuthGate();
  await fetchTransactions();
}

async function restoreSession() {
  const saved = loadSession();
  if (!saved || !saved.user) {
    renderAuthGate();
    return;
  }

  if (state.useApi && state.apiUrl && saved.token) {
    try {
      const res = await fetch(`${state.apiUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${saved.token}` },
      });
      if (!res.ok) throw new Error("Token invalid");
      const data = await res.json();
      state.token = saved.token;
      state.user = data.user;
      renderAuthGate();
      await fetchTransactions();
      return;
    } catch {
      clearSession();
      state.token = null;
      state.user = null;
      renderAuthGate();
      return;
    }
  }

  state.user = saved.user;
  state.token = saved.token || null;
  renderAuthGate();
  await fetchTransactions();
}

function handleLogout() {
  clearSession();
  state.token = null;
  state.user = null;
  state.transactions = [];
  state.selectedBucketKey = null;
  renderAuthGate();
}

async function fetchTransactions() {
  if (!state.user) return;

  if (state.useApi && state.apiUrl && state.token) {
    try {
      const res = await fetch(`${state.apiUrl}/transactions`, {
        headers: authHeaders(),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.transactions = Array.isArray(data) ? data : [];
      renderAll();
      return;
    } catch (err) {
      console.warn("Gagal mengambil transaksi dari API:", err);
    }
  }

  state.transactions = getLocalTransactions();
  renderAll();
}

async function createTransaction(payload) {
  if (!state.user) return;

  const cleanPayload = {
    ...payload,
    type: normalizeTxType(payload.type),
  };

  if (state.useApi && state.apiUrl && state.token) {
    try {
      const res = await fetch(`${state.apiUrl}/transactions`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(cleanPayload),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchTransactions();
      return;
    } catch (err) {
      console.warn("Gagal menyimpan ke API, simpan ke lokal user:", err);
    }
  }

  const localList = getLocalTransactions();
  const newItem = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    ...cleanPayload,
  };
  localList.unshift(newItem);
  setLocalTransactions(localList);
  state.transactions = localList;
  renderAll();
}

async function deleteTransaction(id) {
  if (!state.user) return;

  if (state.useApi && state.apiUrl && state.token) {
    try {
      const res = await fetch(`${state.apiUrl}/transactions/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchTransactions();
      return;
    } catch (err) {
      console.warn("Gagal menghapus lewat API:", err);
    }
  }

  const filtered = getLocalTransactions().filter((item) => String(item.id) !== String(id));
  setLocalTransactions(filtered);
  state.transactions = filtered;
  renderAll();
}

async function clearAllTransactions() {
  if (!state.user) return;

  if (state.useApi && state.apiUrl && state.token) {
    try {
      const res = await fetch(`${state.apiUrl}/transactions`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchTransactions();
      return;
    } catch (err) {
      console.warn("Gagal menghapus semua transaksi lewat API:", err);
    }
  }

  setLocalTransactions([]);
  state.transactions = [];
  state.selectedBucketKey = null;
  renderAll();
}

function renderSummary() {
  const periodTx = getPeriodFilteredTransactions();
  const { totalIncome, totalExpense, balance } = getTotals(periodTx);
  if (els.balanceValue) els.balanceValue.textContent = formatRupiah(balance);
  if (els.incomeValue) els.incomeValue.textContent = formatRupiah(totalIncome);
  if (els.expenseValue) els.expenseValue.textContent = formatRupiah(totalExpense);
  return { totalIncome, totalExpense };
}

function buildRecapRows() {
  const periodTx = getPeriodFilteredTransactions();
  const map = new Map();

  for (const tx of periodTx) {
    const key = getBucketKeyForTransaction(tx);
    if (!map.has(key)) {
      map.set(key, {
        key,
        label: getBucketLabel(key),
        count: 0,
        income: 0,
        expense: 0,
      });
    }
    const bucket = map.get(key);
    bucket.count += 1;
    const amt = Number(tx.amount) || 0;
    const txType = normalizeTxType(tx.type);
    if (txType === "income") bucket.income += amt;
    else if (txType === "expense") bucket.expense += amt;
  }

  return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
}

function renderRecapSection() {
  if (!els.recapSection || !els.recapTableBody) return;

  if (state.period === "day") {
    els.recapSection.classList.add("hidden");
    state.selectedBucketKey = null;
    return;
  }

  els.recapSection.classList.remove("hidden");

  if (els.recapTitle) {
    if (state.period === "week") {
      els.recapTitle.textContent = "Rekap Harian dalam Minggu Ini (Klik baris untuk menyaring)";
    } else if (state.period === "month") {
      els.recapTitle.textContent = "Rekap Total Mingguan Bulan Ini (Klik baris untuk menyaring)";
    } else {
      els.recapTitle.textContent = "Rekap Total Bulanan Tahun Ini (Klik baris untuk menyaring)";
    }
  }

  if (els.resetBucketFilterBtn) {
    els.resetBucketFilterBtn.classList.toggle("hidden", !state.selectedBucketKey);
  }

  const buckets = buildRecapRows();
  if (buckets.length === 0) {
    els.recapTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-state">Belum ada rekap pada periode ini.</td>
      </tr>
    `;
    return;
  }

  els.recapTableBody.innerHTML = buckets
    .map((b) => {
      const diff = b.income - b.expense;
      const isSelected = state.selectedBucketKey === b.key;
      const diffClass = diff >= 0 ? "income" : "expense";
      const diffSign = diff >= 0 ? "+" : "-";

      return `
        <tr class="recap-row ${isSelected ? "active-bucket" : ""}" data-bucket-key="${escapeHtml(b.key)}">
          <td><strong>${escapeHtml(b.label)}</strong></td>
          <td class="text-center">${b.count} trx</td>
          <td class="text-right value income" style="font-size:13px;margin-top:0;">${formatRupiah(b.income)}</td>
          <td class="text-right value expense" style="font-size:13px;margin-top:0;">${formatRupiah(b.expense)}</td>
          <td class="text-right"><strong class="value ${diffClass}" style="font-size:13px;margin-top:0;">${diffSign} ${formatRupiah(Math.abs(diff))}</strong></td>
        </tr>
      `;
    })
    .join("");
}

function renderTable() {
  if (!els.tableBody) return;

  if (els.detailTableTitle) {
    els.detailTableTitle.textContent = state.selectedBucketKey
      ? `Detail Transaksi — ${getBucketLabel(state.selectedBucketKey)}`
      : "Detail Transaksi Periode Aktif";
  }

  const rows = getVisibleTransactions();

  if (rows.length === 0) {
    els.tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">Belum ada transaksi pada periode atau filter ini.</td>
      </tr>
    `;
    return;
  }

  els.tableBody.innerHTML = rows
    .map((item) => {
      const isIncome = normalizeTxType(item.type) === "income";
      const labelType = isIncome ? "Pemasukan" : "Pengeluaran";
      const sign = isIncome ? "+" : "-";
      const noteText = item.note ? ` — ${escapeHtml(item.note)}` : "";
      const dateStr = formatDateSafe(item.transaction_date || item.date);

      return `
        <tr>
          <td>${escapeHtml(dateStr)}</td>
          <td>
            <strong>${escapeHtml(item.title)}</strong>
            <span class="hint">${noteText}</span>
          </td>
          <td>${escapeHtml(item.category || "-")}</td>
          <td><span class="pill ${isIncome ? "income" : "expense"}">${labelType}</span></td>
          <td class="text-right"><strong>${sign} ${formatRupiah(item.amount)}</strong></td>
          <td class="text-center">
            <button type="button" class="btn-delete" data-delete-id="${escapeHtml(item.id)}">Hapus</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderChart(totalIncome, totalExpense) {
  if (!els.chartCanvas || typeof Chart === "undefined") return;

  if (state.chartInstance) {
    state.chartInstance.destroy();
  }

  state.chartInstance = new Chart(els.chartCanvas, {
    type: "doughnut",
    data: {
      labels: ["Pemasukan", "Pengeluaran"],
      datasets: [
        {
          data: [totalIncome, totalExpense],
          backgroundColor: ["#10b981", "#ef4444"],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
        },
      },
    },
  });
}

function renderAll() {
  renderPeriodBanner();
  const { totalIncome, totalExpense } = renderSummary();
  renderRecapSection();
  renderTable();
  renderChart(totalIncome, totalExpense);
}

function printReport() {
  if (!state.user) {
    alert("Silakan masuk ke akun terlebih dahulu.");
    return;
  }
  const rowsData = getVisibleTransactions();
  if (rowsData.length === 0) {
    alert("Belum ada data transaksi pada periode ini untuk dicetak.");
    return;
  }

  const { totalIncome, totalExpense, balance } = getTotals(rowsData);
  const rowsHtml = rowsData
    .map((t) => {
      const isIncome = normalizeTxType(t.type) === "income";
      const label = isIncome ? "Pemasukan" : "Pengeluaran";
      const sign = isIncome ? "+" : "-";
      const color = isIncome ? "#059669" : "#dc2626";
      const dateStr = formatDateSafe(t.transaction_date || t.date);

      return `
        <tr>
          <td>${escapeHtml(dateStr)}</td>
          <td><strong>${escapeHtml(t.title)}</strong></td>
          <td>${escapeHtml(t.category || "-")}</td>
          <td style="color:${color};font-weight:600;">${label}</td>
          <td>${escapeHtml(t.note || "-")}</td>
          <td style="text-align:right;color:${color};font-weight:600;">${sign} ${formatRupiah(t.amount)}</td>
        </tr>
      `;
    })
    .join("");

  const closeTag = "</" + "script>";
  const periodText = els.periodLabelBanner ? els.periodLabelBanner.textContent : "";
  const printHtml = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <title>Laporan Keuangan — ${escapeHtml(state.user.name)}</title>
      <style>
        body { font-family: system-ui, sans-serif; color: #0f172a; padding: 28px; }
        h1 { font-size: 20px; margin-bottom: 4px; }
        .meta { color: #64748b; font-size: 13px; margin-bottom: 20px; }
        .summary { display: flex; gap: 12px; margin-bottom: 22px; }
        .box { flex: 1; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
        .box span { display: block; font-size: 12px; color: #64748b; }
        .box strong { font-size: 16px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th, td { border-bottom: 1px solid #e2e8f0; padding: 9px 8px; text-align: left; }
        th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <h1>Laporan Keuangan DompetKu — ${escapeHtml(state.user.name)}</h1>
      <div class="meta">${escapeHtml(periodText)} • Dicetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</div>
      <div class="summary">
        <div class="box"><span>Saldo Periode</span><strong>${formatRupiah(balance)}</strong></div>
        <div class="box"><span>Pemasukan Periode</span><strong style="color:#059669;">${formatRupiah(totalIncome)}</strong></div>
        <div class="box"><span>Pengeluaran Periode</span><strong style="color:#dc2626;">${formatRupiah(totalExpense)}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Judul</th>
            <th>Kategori</th>
            <th>Jenis</th>
            <th>Catatan</th>
            <th style="text-align:right;">Nominal</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>
        window.addEventListener("load", function () {
          setTimeout(function () { window.print(); }, 150);
        });
      ${closeTag}
    </body>
    </html>
  `;

  const printWindow = window.open("", "_blank", "width=900,height=650");
  if (!printWindow) {
    alert("Izinkan pop-up di browser untuk membuka tampilan cetak.");
    return;
  }

  printWindow.document.open();
  printWindow.document.write(printHtml);
  printWindow.document.close();
}

function exportToCsv() {
  if (!state.user) {
    alert("Silakan masuk ke akun terlebih dahulu.");
    return;
  }
  const rowsData = getVisibleTransactions();
  if (rowsData.length === 0) {
    alert("Belum ada data transaksi pada periode ini untuk di-export.");
    return;
  }

  const { totalIncome, totalExpense, balance } = getTotals(rowsData);
  const headers = ["Tanggal", "Judul", "Kategori", "Jenis", "Nominal (Rp)", "Catatan"];

  const dataLines = rowsData.map((t) => {
    const isIncome = normalizeTxType(t.type) === "income";
    const typeLabel = isIncome ? "Pemasukan" : "Pengeluaran";
    const signedAmount = isIncome ? Number(t.amount) || 0 : -(Number(t.amount) || 0);
    const dateStr = formatDateSafe(t.transaction_date || t.date);
    const safeDateCell = dateStr !== "-" ? `="${dateStr}"` : "-";

    return [
      safeDateCell,
      t.title || "",
      t.category || "",
      typeLabel,
      signedAmount,
      t.note || "-",
    ]
      .map((val) => `"${String(val).replaceAll('"', '""')}"`)
      .join(";");
  });

  const summaryLines = [
    "",
    `"Total Pemasukan";"";"";"";${totalIncome};""`,
    `"Total Pengeluaran";"";"";"";${-totalExpense};""`,
    `"Saldo Bersih";"";"";"";${balance};""`,
  ];

  const csvContent = [headers.join(";"), ...dataLines, ...summaryLines].join("\r\n");
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dompetku-${state.period}-${state.anchorDate || getTodayString()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function attachEvents() {
  if (els.tabLogin) els.tabLogin.addEventListener("click", () => switchAuthMode("login"));
  if (els.tabRegister) els.tabRegister.addEventListener("click", () => switchAuthMode("register"));
  if (els.authForm) els.authForm.addEventListener("submit", handleAuthSubmit);
  if (els.logoutBtn) els.logoutBtn.addEventListener("click", handleLogout);

  els.periodTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.period = btn.getAttribute("data-period") || "day";
      state.selectedBucketKey = null;
      els.periodTabs.forEach((t) => t.classList.toggle("active", t === btn));
      renderAll();
    });
  });

  if (els.prevPeriodBtn) els.prevPeriodBtn.addEventListener("click", () => shiftPeriod(-1));
  if (els.nextPeriodBtn) els.nextPeriodBtn.addEventListener("click", () => shiftPeriod(1));
  if (els.todayPeriodBtn) {
    els.todayPeriodBtn.addEventListener("click", () => {
      state.anchorDate = getTodayString();
      state.selectedBucketKey = null;
      if (els.anchorDateInput) els.anchorDateInput.value = state.anchorDate;
      renderAll();
    });
  }

  if (els.anchorDateInput) {
    els.anchorDateInput.addEventListener("change", (e) => {
      state.anchorDate = e.target.value || getTodayString();
      state.selectedBucketKey = null;
      renderAll();
    });
  }

  if (els.recapTableBody) {
    els.recapTableBody.addEventListener("click", (e) => {
      const row = e.target.closest("[data-bucket-key]");
      if (!row) return;
      const key = row.getAttribute("data-bucket-key");
      state.selectedBucketKey = state.selectedBucketKey === key ? null : key;
      renderRecapSection();
      renderTable();
    });
  }

  if (els.resetBucketFilterBtn) {
    els.resetBucketFilterBtn.addEventListener("click", () => {
      state.selectedBucketKey = null;
      renderAll();
    });
  }

  if (els.transactionForm) {
    els.transactionForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chosenDate = els.dateInput?.value || getTodayString();
      const payload = {
        title: (els.titleInput?.value || "").trim(),
        amount: Number(els.amountInput?.value),
        type: normalizeTxType(els.typeInput?.value || "expense"),
        category: (els.categoryInput?.value || "").trim() || "Umum",
        transaction_date: chosenDate,
        note: (els.noteInput?.value || "").trim(),
      };

      if (!payload.title || !(payload.amount > 0)) return;

      await createTransaction(payload);
      if (els.titleInput) els.titleInput.value = "";
      if (els.amountInput) els.amountInput.value = "";
      if (els.noteInput) els.noteInput.value = "";
      if (els.dateInput) els.dateInput.value = getTodayString();
    });
  }

  if (els.tableBody) {
    els.tableBody.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-delete-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-delete-id");
      if (confirm("Hapus transaksi ini?")) {
        await deleteTransaction(id);
      }
    });
  }

  if (els.filterType) {
    els.filterType.addEventListener("change", (e) => {
      state.filterType = e.target.value;
      renderTable();
    });
  }

  if (els.scrollTopTableBtn && els.tableBody) {
    els.scrollTopTableBtn.addEventListener("click", () => {
      const wrapper = els.tableBody.closest(".table-responsive");
      if (wrapper) {
        wrapper.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  if (els.clearAllBtn) {
    els.clearAllBtn.addEventListener("click", async () => {
      if (state.transactions.length === 0) return;
      if (confirm("Yakin ingin menghapus semua transaksi akun ini?")) {
        await clearAllTransactions();
      }
    });
  }

  if (els.printPdfBtn) els.printPdfBtn.addEventListener("click", printReport);
  if (els.exportCsvBtn) els.exportCsvBtn.addEventListener("click", exportToCsv);
}

document.addEventListener("DOMContentLoaded", async () => {
  setDefaultDates();
  attachEvents();
  await detectBackendMode();
  await restoreSession();
});