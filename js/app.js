import {
  MONTHS_ID,
  MONTHS_SHORT,
  DAYS_SHORT,
  formatRp,
  formatHeroRpHtml,
  formatCompactRp,
  toIsoDate,
  formatHumanDate,
  escapeHtml,
  evaluateMathExpr
} from './format.js';
import {
  CATEGORIES,
  loadState,
  saveState,
  resetState,
  getCategoryMeta
} from './storage.js';
import {
  computeMonthlyMetrics,
  answerSavvyQuery,
  parseNaturalTransaction
} from './savvy.js';

const NAV_ITEMS = [
  { id: 'beranda', label: 'Beranda', icon: '🏠' },
  { id: 'dompet', label: 'Dompet', icon: '💳' },
  { id: 'transaksi', label: 'Transaksi', icon: '🧾' },
  { id: 'laporan', label: 'Laporan', icon: '📊', badge: 'AI' },
  { id: 'anggaran', label: 'Anggaran', icon: '🎯' },
  { id: 'kalender', label: 'Kalender', icon: '📅' },
  { id: 'target', label: 'Target', icon: '🏝️' },
  { id: 'hutang', label: 'Hutang & Piutang', icon: '🤝' },
  { id: 'rutin', label: 'Rutin & Cicilan', icon: '🔄' },
  { id: 'aset', label: 'Aset', icon: '📈' },
  { id: 'savvy', label: 'Savvy AI', icon: '✨' },
  { id: 'pengaturan', label: 'Pengaturan', icon: '⚙️' }
];

const MODE_LABELS = {
  personal: { name: 'Personal', badge: '' },
  couple: { name: 'Couple', badge: 'DUO' },
  bisnis: { name: 'Bisnis', badge: 'BIZ' }
};

let state = loadState();
const now = new Date();
let currentYear = now.getFullYear();
let currentMonth = now.getMonth();
let activeView = 'beranda';
let searchQuery = '';
let txFilterType = 'all';
let txFilterWallet = 'all';
let selectedCalendarDay = null;
let savvyMessages = [
  {
    sender: 'ai',
    text: 'Halo! Aku **Savvy**, asisten keuanganmu. Tanyakan apa saja tentang pengeluaranmu bulan ini, atau langsung ketik catatan transaksi seperti *"kopi kenangan 28rb"*.'
  }
];
let deferredInstallPrompt = null;

// DOM refs
const viewEl = document.getElementById('view-container');
const modalRoot = document.getElementById('modal-root');
const toastEl = document.getElementById('toast');

function getProfile() {
  return state.profiles[state.mode];
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function applyThemeAndMode() {
  document.documentElement.setAttribute('data-theme', state.theme || 'light');
  document.documentElement.setAttribute('data-mode', state.mode || 'personal');

  const meta = MODE_LABELS[state.mode] || MODE_LABELS.personal;
  document.getElementById('sidebar-mode-label').textContent = meta.name;
  const sBadge = document.getElementById('sidebar-mode-badge');
  if (meta.badge) {
    sBadge.textContent = meta.badge;
    sBadge.classList.remove('hidden');
  } else {
    sBadge.classList.add('hidden');
  }
  document.getElementById('mobile-mode-pill').textContent = `${meta.name} ⌄`;
}

function getTotalBalance(profile) {
  return profile.wallets.reduce((sum, w) => sum + (Number(w.balance) || 0), 0);
}

function renderChrome() {
  applyThemeAndMode();
  const profile = getProfile();
  const totalBal = getTotalBalance(profile);
  document.getElementById('sidebar-total-balance').innerHTML = formatHeroRpHtml(totalBal);
  document.getElementById('current-month-label').textContent = `${MONTHS_SHORT[currentMonth]} ${currentYear}`;

  const navInfo = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];
  document.getElementById('page-title').textContent = navInfo.label;
  document.getElementById('page-subtitle').textContent = `${MODE_LABELS[state.mode].name} · ${MONTHS_ID[currentMonth]} ${currentYear}`;

  // Sidebar nav
  const navContainer = document.getElementById('sidebar-nav');
  navContainer.innerHTML = NAV_ITEMS.map((item) => `
    <button class="nav-item ${activeView === item.id ? 'active' : ''}" data-nav="${item.id}" type="button">
      <span class="nav-icon">${item.icon}</span>
      <span>${item.label}</span>
      ${item.badge ? `<span class="ai-tag">${item.badge}</span>` : ''}
    </button>
  `).join('');

  // Mobile bottom dock active state
  document.querySelectorAll('.dock-btn').forEach((btn) => {
    const nav = btn.getAttribute('data-nav');
    const isMoreActive = !['beranda', 'dompet', 'laporan'].includes(activeView) && nav === 'lainnya';
    btn.classList.toggle('on', nav === activeView || isMoreActive);
  });
}

function navigateTo(view) {
  activeView = view;
  renderAll();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderAll() {
  renderChrome();
  const profile = getProfile();
  const metrics = computeMonthlyMetrics(profile, currentYear, currentMonth);

  switch (activeView) {
    case 'beranda':
      renderBeranda(profile, metrics);
      break;
    case 'dompet':
      renderDompet(profile, metrics);
      break;
    case 'transaksi':
      renderTransaksi(profile);
      break;
    case 'laporan':
      renderLaporan(profile, metrics);
      break;
    case 'anggaran':
      renderAnggaran(profile, metrics);
      break;
    case 'kalender':
      renderKalender(profile, metrics);
      break;
    case 'target':
      renderTarget(profile);
      break;
    case 'hutang':
      renderHutang(profile);
      break;
    case 'rutin':
      renderRutin(profile);
      break;
    case 'aset':
      renderAset(profile);
      break;
    case 'savvy':
      renderSavvyView(profile);
      break;
    case 'pengaturan':
      renderPengaturan(profile);
      break;
    default:
      renderBeranda(profile, metrics);
  }
}

/* ---------- SHARED COMPONENTS ---------- */
function renderTxRowHtml(tx, profile) {
  const wallet = profile.wallets.find((w) => w.id === tx.walletId);
  const toWallet = tx.toWalletId ? profile.wallets.find((w) => w.id === tx.toWalletId) : null;

  let emoji = '⇄';
  let catName = 'Transfer';
  let amtClass = 'transfer';
  let amtStr = formatRp(tx.amount);

  if (tx.type === 'expense') {
    const cat = getCategoryMeta(tx.categoryId);
    emoji = cat.emoji;
    catName = cat.name;
    amtClass = 'neg';
    amtStr = `-${formatRp(tx.amount)}`;
  } else if (tx.type === 'income') {
    const cat = getCategoryMeta(tx.categoryId);
    emoji = cat.emoji;
    catName = cat.name;
    amtClass = 'pos';
    amtStr = `+${formatRp(tx.amount)}`;
  } else {
    catName = `${wallet?.name || 'Dompet'} → ${toWallet?.name || 'Dompet'}`;
  }

  return `
    <div class="tx-row" data-tx-id="${tx.id}">
      <div class="tx-emoji">${emoji}</div>
      <div class="tx-info">
        <div class="tx-title">${escapeHtml(tx.note || catName)}</div>
        <div class="tx-sub">
          <span>${escapeHtml(catName)}</span>
          <span>·</span>
          <span>${escapeHtml(wallet?.name || '')}</span>
          <span>·</span>
          <span>${formatHumanDate(tx.date)}</span>
        </div>
      </div>
      <div class="tx-amt ${amtClass}">${amtStr}</div>
    </div>
  `;
}

function renderWalletStackHtml(wallets, compact = true) {
  const ordered = [...wallets].reverse(); // Last card is front hero card
  return `
    <div class="wallet-stack">
      ${ordered.map((w, idx) => {
        const isFront = idx === ordered.length - 1;
        const textCls = w.darkText ? 'light-text-dark' : '';
        if (!isFront && compact) {
          return `
            <div class="wcard compact ${textCls}" data-wallet-id="${w.id}" style="background:${w.color};">
              <div class="wcard-top">
                <div class="wcard-name">
                  <span class="wcard-icon">${w.emoji || '💳'}</span>
                  <span>${escapeHtml(w.name)}</span>
                </div>
                <div class="wcard-bal">${formatRp(w.balance)}</div>
              </div>
            </div>
          `;
        }
        return `
          <div class="wcard hero ${textCls}" data-wallet-id="${w.id}" style="background:${w.color};">
            <div class="wcard-top">
              <div class="wcard-name">
                <span class="wcard-icon">${w.emoji || '💳'}</span>
                <span>${escapeHtml(w.name)}</span>
              </div>
              <span style="font-size:12px;font-weight:700;opacity:0.78;">${escapeHtml(w.type)}</span>
            </div>
            <div class="wcard-bal-big tnum">${formatHeroRpHtml(w.balance)}</div>
            <div class="wcard-actions">
              <div style="display:flex;gap:6px;">
                <button class="wcard-pill-btn" data-quick-cat-wallet="${w.id}" type="button">+ Catat</button>
                <button class="wcard-pill-btn" data-quick-trf-wallet="${w.id}" type="button">⇄ Transfer</button>
              </div>
              <span class="wcard-arrow">↗</span>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* ---------- VIEWS ---------- */
function renderBeranda(profile, metrics) {
  const budgetPct = metrics.totalBudget > 0 ? Math.min(100, Math.round((metrics.expense / metrics.totalBudget) * 100)) : 0;
  const recentTx = [...profile.transactions]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 6);

  const upcomingItems = [
    ...profile.recurring.map((r) => ({ title: r.title, emoji: r.emoji, amount: r.amount, sub: `Tgl ${r.dayOfMonth} tiap bulan` })),
    ...profile.debts.filter((d) => !d.settled).map((d) => ({ title: d.person, emoji: d.kind === 'hutang' ? '💸' : '🤝', amount: d.amount, sub: `Jatuh tempo ${formatHumanDate(d.due)}` }))
  ].slice(0, 4);

  const healthLabel = metrics.healthScore === 0 ? 'Belum ada data' : metrics.healthScore >= 80 ? 'Sangat Baik' : metrics.healthScore >= 65 ? 'Cukup Sehat' : 'Perlu Hemat';

  viewEl.innerHTML = `
    <section class="kpi-grid">
      <div class="card card-dark">
        <div class="kpi-label">Pengeluaran ${MONTHS_ID[currentMonth]}</div>
        <div class="kpi-value tnum">${formatHeroRpHtml(metrics.expense)}</div>
        <div class="kpi-meta">
          <span class="pill-brand">Aman ${formatRp(metrics.safeDaily)}/hari</span>
          <span style="color:#a8a8a8;">${budgetPct}% dari anggaran</span>
        </div>
        <div class="pb ${budgetPct > 100 ? 'over' : budgetPct > 80 ? 'warn' : ''}">
          <span style="width:${Math.min(100, budgetPct)}%"></span>
        </div>
      </div>

      <div class="card">
        <div class="kpi-label">Pemasukan ${MONTHS_ID[currentMonth]}</div>
        <div class="kpi-value tnum" style="color:var(--pos);">${formatHeroRpHtml(metrics.income)}</div>
        <div class="kpi-meta">
          <span class="pill-pos">Aktif</span>
          <span class="muted">${metrics.monthTx.filter((t) => t.type === 'income').length} transaksi masuk</span>
        </div>
      </div>

      <div class="card">
        <div class="kpi-label">Arus bersih & Kesehatan</div>
        <div class="kpi-value tnum">${formatRp(metrics.netFlow, true)}</div>
        <div class="kpi-meta">
          <span class="pill-pos">Skor ${metrics.healthScore}/100 · ${healthLabel}</span>
          <span class="pill-warn">🔥 ${profile.streak || 0} hari</span>
        </div>
      </div>
    </section>

    <section class="bento-grid">
      <div class="stack-col">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Transaksi terbaru</h2>
            <button class="link-btn" data-goto="transaksi" type="button">Lihat semua →</button>
          </div>
          <div class="tx-list">
            ${recentTx.length ? recentTx.map((t) => renderTxRowHtml(t, profile)).join('') : '<div class="muted" style="padding:18px 0;">Belum ada transaksi. Ketuk + Catat untuk memulai.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Ringkasan Anggaran 50/30/20</h2>
            <button class="link-btn" data-goto="anggaran" type="button">Atur →</button>
          </div>
          ${renderBudgetGroupSummaryHtml(profile, metrics)}
        </div>
      </div>

      <div class="stack-col">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Dompet (${profile.wallets.length})</h2>
            <button class="link-btn" data-goto="dompet" type="button">Kelola →</button>
          </div>
          ${renderWalletStackHtml(profile.wallets, true)}
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Jatuh tempo & Rutin</h2>
            <button class="link-btn" data-goto="rutin" type="button">Semua →</button>
          </div>
          <div class="tx-list">
            ${upcomingItems.length ? upcomingItems.map((u) => `
              <div class="tx-row" style="cursor:default;">
                <div class="tx-emoji">${u.emoji}</div>
                <div class="tx-info">
                  <div class="tx-title">${escapeHtml(u.title)}</div>
                  <div class="tx-sub">${escapeHtml(u.sub)}</div>
                </div>
                <div class="tx-amt">${formatRp(u.amount)}</div>
              </div>
            `).join('') : '<div class="muted">Tidak ada tagihan mendesak.</div>'}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderBudgetGroupSummaryHtml(profile, metrics) {
  const groups = [
    { key: 'needs', label: 'Kebutuhan · 50%' },
    { key: 'wants', label: 'Keinginan · 30%' },
    { key: 'savings', label: 'Tabungan · 20%' }
  ];
  return groups.map((g) => {
    const items = profile.budgets.filter((b) => b.group === g.key);
    const limit = items.reduce((s, b) => s + b.limit, 0);
    const spent = items.reduce((s, b) => s + (metrics.byCategory[b.categoryId] || 0), 0);
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const statusCls = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
    return `
      <div class="budget-item">
        <div class="budget-item-top">
          <strong>${g.label}</strong>
          <span class="tnum" style="font-size:13px;">${formatRp(spent)} / ${formatRp(limit)}</span>
        </div>
        <div class="pb ${statusCls}"><span style="width:${Math.min(100, pct)}%"></span></div>
      </div>
    `;
  }).join('');
}

function renderDompet(profile) {
  const total = getTotalBalance(profile);
  viewEl.innerHTML = `
    <div class="card card-dark" style="margin-bottom:16px;">
      <div class="card-header" style="margin-bottom:8px;">
        <div>
          <div class="kpi-label">${profile.wallets.length} dompet aktif · total saldo</div>
          <div class="kpi-value tnum">${formatHeroRpHtml(total)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btn-new-wallet" class="btn-brand" type="button">+ Tambah Dompet</button>
          <button id="btn-transfer-wallet" class="btn-ghost-dark" type="button">⇄ Transfer</button>
        </div>
      </div>
    </div>

    <div class="bento-grid">
      <div>
        ${renderWalletStackHtml(profile.wallets, false)}
      </div>
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Distribusi Saldo</h2>
        </div>
        <div class="tx-list">
          ${profile.wallets.map((w) => {
            const pct = total > 0 ? Math.round((w.balance / total) * 100) : 0;
            return `
              <div class="tx-row" data-wallet-id="${w.id}">
                <div class="tx-emoji" style="background:${w.color};color:${w.darkText ? '#121212' : '#fff'};">${w.emoji || '💳'}</div>
                <div class="tx-info">
                  <div class="tx-title">${escapeHtml(w.name)}</div>
                  <div class="tx-sub">${escapeHtml(w.type)} · ${pct}% dari total</div>
                </div>
                <div class="tx-amt">${formatRp(w.balance)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-new-wallet')?.addEventListener('click', openAddWalletModal);
  document.getElementById('btn-transfer-wallet')?.addEventListener('click', () => openTxModal({ type: 'transfer' }));
}

function renderTransaksi(profile) {
  const q = searchQuery.trim().toLowerCase();
  const filtered = profile.transactions
    .filter((t) => {
      if (txFilterType !== 'all' && t.type !== txFilterType) return false;
      if (txFilterWallet !== 'all' && t.walletId !== txFilterWallet && t.toWalletId !== txFilterWallet) return false;
      if (q) {
        const cat = getCategoryMeta(t.categoryId).name.toLowerCase();
        const note = (t.note || '').toLowerCase();
        if (!cat.includes(q) && !note.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  viewEl.innerHTML = `
    <div class="card" style="margin-bottom:14px;">
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
        <div class="chip-row">
          ${[
            { k: 'all', l: 'Semua' },
            { k: 'expense', l: 'Keluar' },
            { k: 'income', l: 'Masuk' },
            { k: 'transfer', l: 'Transfer' }
          ].map((c) => `<button class="chip ${txFilterType === c.k ? 'active' : ''}" data-filter-type="${c.k}" type="button">${c.l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="filter-wallet-select" class="input-light" style="width:auto;padding:7px 12px;border-radius:999px;">
            <option value="all">Semua dompet</option>
            ${profile.wallets.map((w) => `<option value="${w.id}" ${txFilterWallet === w.id ? 'selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}
          </select>
          <button id="btn-export-csv" class="chip" type="button">⬇ Export CSV</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Daftar Transaksi (${filtered.length})</h2>
        <button id="btn-tx-add-inline" class="btn-brand" style="padding:7px 14px;font-size:13px;" type="button">+ Catat</button>
      </div>
      <div class="tx-list">
        ${filtered.length ? filtered.map((t) => renderTxRowHtml(t, profile)).join('') : '<div class="muted" style="padding:20px 0;">Tidak ada transaksi yang cocok dengan filter.</div>'}
      </div>
    </div>
  `;

  document.querySelectorAll('[data-filter-type]').forEach((b) => {
    b.addEventListener('click', () => {
      txFilterType = b.getAttribute('data-filter-type');
      renderTransaksi(profile);
    });
  });
  document.getElementById('filter-wallet-select')?.addEventListener('change', (e) => {
    txFilterWallet = e.target.value;
    renderTransaksi(profile);
  });
  document.getElementById('btn-export-csv')?.addEventListener('click', () => exportCsv(profile));
  document.getElementById('btn-tx-add-inline')?.addEventListener('click', () => openTxModal());
}

function renderLaporan(profile, metrics) {
  // Build 6-month trend bars
  const monthsData = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(currentYear, currentMonth - i, 1);
    const m = computeMonthlyMetrics(profile, d.getFullYear(), d.getMonth());
    monthsData.push({ label: MONTHS_SHORT[d.getMonth()], income: m.income, expense: m.expense });
  }
  const maxVal = Math.max(100000, ...monthsData.map((x) => Math.max(x.income, x.expense)));

  const catEntries = Object.entries(metrics.byCategory).sort((a, b) => b[1] - a[1]);

  viewEl.innerHTML = `
    <div class="kpi-grid">
      <div class="card card-dark">
        <div class="kpi-label">Skor Kesehatan Keuangan</div>
        <div class="kpi-value tnum">${metrics.healthScore}<small>/100</small></div>
        <div class="kpi-meta"><span class="pill-brand">${metrics.healthScore >= 80 ? 'Sangat Baik' : 'Stabil'}</span></div>
      </div>
      <div class="card">
        <div class="kpi-label">Rasio Tabungan Bulan Ini</div>
        <div class="kpi-value tnum">${metrics.income > 0 ? Math.max(0, Math.round(((metrics.income - metrics.expense) / metrics.income) * 100)) : 0}%</div>
        <div class="kpi-meta"><span class="muted">Target ideal minimal 20%</span></div>
      </div>
      <div class="card">
        <div class="kpi-label">Asisten Analisa AI</div>
        <div style="margin-top:8px;">
          <button class="btn-brand" data-goto="savvy" type="button">✨ Tanya Savvy tentang laporan ini</button>
        </div>
      </div>
    </div>

    <div class="bento-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Tren Arus Kas 6 Bulan</h2>
          <span class="muted" style="font-size:12px;">Hijau = Masuk · Aksen = Keluar</span>
        </div>
        <svg viewBox="0 0 540 220" style="width:100%;height:auto;display:block;">
          ${monthsData.map((m, idx) => {
            const x = 24 + idx * 86;
            const hInc = Math.max(4, Math.round((m.income / maxVal) * 150));
            const hExp = Math.max(4, Math.round((m.expense / maxVal) * 150));
            return `
              <rect x="${x}" y="${180 - hInc}" width="24" height="${hInc}" rx="6" fill="#157a41"></rect>
              <rect x="${x + 28}" y="${180 - hExp}" width="24" height="${hExp}" rx="6" fill="var(--brand)"></rect>
              <text x="${x + 26}" y="204" text-anchor="middle" fill="var(--mute)" font-size="12" font-weight="600">${m.label}</text>
            `;
          }).join('')}
        </svg>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Rincian Pengeluaran Kategori</h2>
        </div>
        <div class="tx-list">
          ${catEntries.length ? catEntries.map(([catId, amt]) => {
            const cat = getCategoryMeta(catId);
            const pct = metrics.expense > 0 ? Math.round((amt / metrics.expense) * 100) : 0;
            return `
              <div class="budget-item">
                <div class="budget-item-top">
                  <span class="budget-cat"><span>${cat.emoji}</span><span>${escapeHtml(cat.name)}</span></span>
                  <span class="tnum"><strong>${formatRp(amt)}</strong> <span class="muted">(${pct}%)</span></span>
                </div>
                <div class="pb"><span style="width:${pct}%"></span></div>
              </div>
            `;
          }).join('') : '<div class="muted">Belum ada pengeluaran di bulan ini.</div>'}
        </div>
      </div>
    </div>
  `;
}

function renderAnggaran(profile, metrics) {
  const totalPct = metrics.totalBudget > 0 ? Math.round((metrics.expense / metrics.totalBudget) * 100) : 0;
  const groups = [
    { key: 'needs', title: 'Kebutuhan · 50%' },
    { key: 'wants', title: 'Keinginan · 30%' },
    { key: 'savings', title: 'Tabungan · 20%' }
  ];

  viewEl.innerHTML = `
    <div class="card card-dark" style="margin-bottom:16px;">
      <div class="card-header" style="margin-bottom:6px;">
        <div>
          <div class="kpi-label">Aman dibelanjakan per hari (${metrics.remainingDays} hari tersisa)</div>
          <div class="kpi-value tnum">${formatHeroRpHtml(metrics.safeDaily)}</div>
        </div>
        <button id="btn-add-budget" class="btn-brand" type="button">+ Tambah Anggaran</button>
      </div>
      <div class="kpi-meta">
        <span style="color:#ccc;">${formatRp(metrics.expense)} terpakai dari ${formatRp(metrics.totalBudget)}</span>
        <span class="pill-brand">${totalPct}%</span>
      </div>
      <div class="pb ${totalPct > 100 ? 'over' : ''}"><span style="width:${Math.min(100, totalPct)}%"></span></div>
    </div>

    <div class="stack-col">
      ${groups.map((g) => {
        const items = profile.budgets.filter((b) => b.group === g.key);
        const gLimit = items.reduce((s, b) => s + b.limit, 0);
        const gSpent = items.reduce((s, b) => s + (metrics.byCategory[b.categoryId] || 0), 0);
        return `
          <div class="card">
            <div class="budget-group-title">
              <span>${g.title}</span>
              <span class="tnum muted">${formatRp(gSpent)} / ${formatRp(gLimit)}</span>
            </div>
            ${items.length ? items.map((b) => {
              const cat = getCategoryMeta(b.categoryId);
              const spent = metrics.byCategory[b.categoryId] || 0;
              const pct = b.limit > 0 ? Math.round((spent / b.limit) * 100) : 0;
              const overAmt = spent - b.limit;
              const cls = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
              return `
                <div class="budget-item">
                  <div class="budget-item-top">
                    <span class="budget-cat"><span>${cat.emoji}</span><span>${escapeHtml(cat.name)}</span></span>
                    <div style="display:flex;align-items:center;gap:8px;">
                      ${overAmt > 0 ? `<span class="pill-neg">+${formatRp(overAmt)} lebih</span>` : `<span class="muted" style="font-size:12px;">${pct}%</span>`}
                      <span class="tnum" style="font-weight:700;">${formatRp(spent)} / ${formatRp(b.limit)}</span>
                    </div>
                  </div>
                  <div class="pb ${cls}"><span style="width:${Math.min(100, pct)}%"></span></div>
                </div>
              `;
            }).join('') : '<div class="muted">Belum ada kategori di kelompok ini.</div>'}
          </div>
        `;
      }).join('')}
    </div>
  `;

  document.getElementById('btn-add-budget')?.addEventListener('click', openAddBudgetModal);
}

function renderKalender(profile, metrics) {
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const todayIso = toIsoDate();

  const dailyMap = {};
  for (const t of metrics.monthTx) {
    if (!dailyMap[t.date]) dailyMap[t.date] = { inc: 0, exp: 0, list: [] };
    if (t.type === 'income') dailyMap[t.date].inc += t.amount;
    if (t.type === 'expense') dailyMap[t.date].exp += t.amount;
    dailyMap[t.date].list.push(t);
  }

  if (!selectedCalendarDay || !selectedCalendarDay.startsWith(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`)) {
    selectedCalendarDay = todayIso;
  }

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div class="cal-cell empty"></div>');
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dData = dailyMap[iso];
    cells.push(`
      <div class="cal-cell ${iso === todayIso ? 'today' : ''} ${iso === selectedCalendarDay ? 'selected' : ''}" data-cal-iso="${iso}">
        <div class="cal-day">${day}</div>
        <div class="cal-sums">
          ${dData?.inc ? `<div style="color:var(--pos);">+${formatCompactRp(dData.inc).replace('Rp ', '')}</div>` : ''}
          ${dData?.exp ? `<div style="color:${iso === selectedCalendarDay ? 'var(--brand)' : 'var(--neg)'};">-${formatCompactRp(dData.exp).replace('Rp ', '')}</div>` : ''}
        </div>
      </div>
    `);
  }

  const dayTx = (dailyMap[selectedCalendarDay]?.list) || [];

  viewEl.innerHTML = `
    <div class="bento-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Kalender Keuangan · ${MONTHS_ID[currentMonth]} ${currentYear}</h2>
        </div>
        <div class="cal-grid">
          ${DAYS_SHORT.map((d) => `<div class="cal-head">${d}</div>`).join('')}
          ${cells.join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${formatHumanDate(selectedCalendarDay)}</h2>
          <button id="btn-cal-add" class="btn-brand" style="padding:6px 12px;font-size:12px;" type="button">+ Catat</button>
        </div>
        <div class="tx-list">
          ${dayTx.length ? dayTx.map((t) => renderTxRowHtml(t, profile)).join('') : '<div class="muted" style="padding:16px 0;">Tidak ada transaksi pada tanggal ini.</div>'}
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-cal-iso]').forEach((el) => {
    el.addEventListener('click', () => {
      selectedCalendarDay = el.getAttribute('data-cal-iso');
      renderKalender(profile, metrics);
    });
  });
  document.getElementById('btn-cal-add')?.addEventListener('click', () => openTxModal({ date: selectedCalendarDay }));
}

function renderTarget(profile) {
  viewEl.innerHTML = `
    <div class="card card-dark" style="margin-bottom:16px;">
      <div class="card-header" style="margin-bottom:0;">
        <div>
          <div class="kpi-label">Gamifikasi & Target Tabungan</div>
          <div class="kpi-value" style="font-size:22px;">👑 Level Master · 🔥 ${profile.streak} hari streak</div>
        </div>
        <button id="btn-add-goal" class="btn-brand" type="button">+ Target Baru</button>
      </div>
    </div>

    <div class="kpi-grid">
      ${profile.goals.length ? profile.goals.map((g) => {
        const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
        return `
          <div class="card">
            <div class="card-header">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:26px;">${g.emoji}</span>
                <div>
                  <div style="font-weight:700;">${escapeHtml(g.name)}</div>
                  <div class="muted" style="font-size:12px;">Target ${formatHumanDate(g.deadline)}</div>
                </div>
              </div>
              <span class="pill-brand">${pct}%</span>
            </div>
            <div class="tnum" style="font-size:18px;font-weight:700;">${formatRp(g.saved)} <span class="muted" style="font-size:13px;font-weight:500;">dari ${formatRp(g.target)}</span></div>
            <div class="pb ok"><span style="width:${pct}%"></span></div>
            <div style="margin-top:12px;display:flex;gap:8px;">
              <button class="chip" data-topup-goal="${g.id}" type="button">+ Nabung Rp 250rb</button>
            </div>
          </div>
        `;
      }).join('') : '<div class="card" style="grid-column:1 / -1;"><div class="muted">Belum ada target tabungan. Ketuk <strong>+ Target Baru</strong> untuk mulai menabung.</div></div>'}
    </div>
  `;

  document.getElementById('btn-add-goal')?.addEventListener('click', openAddGoalModal);
  document.querySelectorAll('[data-topup-goal]').forEach((b) => {
    b.addEventListener('click', () => {
      const g = profile.goals.find((x) => x.id === b.getAttribute('data-topup-goal'));
      if (g) {
        g.saved += 250000;
        saveState(state);
        showToast(`Menambah Rp 250.000 ke ${g.name}!`);
        renderTarget(profile);
      }
    });
  });
}

function renderHutang(profile) {
  const totalHutang = profile.debts.filter((d) => d.kind === 'hutang' && !d.settled).reduce((s, d) => s + d.amount, 0);
  const totalPiutang = profile.debts.filter((d) => d.kind === 'piutang' && !d.settled).reduce((s, d) => s + d.amount, 0);

  viewEl.innerHTML = `
    <div class="kpi-grid">
      <div class="card">
        <div class="kpi-label">Total Piutang (Uangmu di orang lain)</div>
        <div class="kpi-value tnum" style="color:var(--pos);">${formatRp(totalPiutang)}</div>
      </div>
      <div class="card">
        <div class="kpi-label">Total Hutang / Cicilan</div>
        <div class="kpi-value tnum" style="color:var(--neg);">${formatRp(totalHutang)}</div>
      </div>
      <div class="card" style="display:flex;align-items:center;justify-content:center;">
        <button id="btn-add-debt" class="btn-brand" type="button">+ Catat Hutang / Piutang</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title">Daftar Catatan</h2></div>
      <div class="tx-list">
        ${profile.debts.length ? profile.debts.map((d) => `
          <div class="tx-row" style="cursor:default;">
            <div class="tx-emoji">${d.kind === 'piutang' ? '🤝' : '💸'}</div>
            <div class="tx-info">
              <div class="tx-title" style="${d.settled ? 'text-decoration:line-through;opacity:0.6;' : ''}">${escapeHtml(d.person)} · ${d.kind === 'piutang' ? 'Piutang' : 'Hutang'}</div>
              <div class="tx-sub">${escapeHtml(d.note)} · Jatuh tempo ${formatHumanDate(d.due)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="tx-amt ${d.kind === 'piutang' ? 'pos' : 'neg'}">${formatRp(d.amount)}</span>
              <button class="chip ${d.settled ? 'active' : ''}" data-toggle-debt="${d.id}" type="button">${d.settled ? 'Lunas ✓' : 'Tandai Lunas'}</button>
            </div>
          </div>
        `).join('') : '<div class="muted">Belum ada catatan hutang atau piutang.</div>'}
      </div>
    </div>
  `;

  document.getElementById('btn-add-debt')?.addEventListener('click', openAddDebtModal);
  document.querySelectorAll('[data-toggle-debt]').forEach((b) => {
    b.addEventListener('click', () => {
      const d = profile.debts.find((x) => x.id === b.getAttribute('data-toggle-debt'));
      if (d) {
        d.settled = !d.settled;
        saveState(state);
        renderHutang(profile);
      }
    });
  });
}

function renderRutin(profile) {
  viewEl.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Tagihan Rutin & Cicilan Bulanan</h2>
        <button id="btn-add-rec" class="btn-brand" style="padding:7px 14px;font-size:13px;" type="button">+ Tambah Rutin</button>
      </div>
      <div class="tx-list">
        ${profile.recurring.length ? profile.recurring.map((r) => `
          <div class="tx-row" style="cursor:default;">
            <div class="tx-emoji">${r.emoji}</div>
            <div class="tx-info">
              <div class="tx-title">${escapeHtml(r.title)}</div>
              <div class="tx-sub">Setiap tanggal ${r.dayOfMonth}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="tx-amt">${formatRp(r.amount)}</span>
              <button class="chip" data-pay-rec="${r.id}" type="button">Catat Bayar</button>
            </div>
          </div>
        `).join('') : '<div class="muted">Belum ada tagihan rutin.</div>'}
      </div>
    </div>
  `;

  document.getElementById('btn-add-rec')?.addEventListener('click', openAddRecurringModal);
  document.querySelectorAll('[data-pay-rec]').forEach((b) => {
    b.addEventListener('click', () => {
      const r = profile.recurring.find((x) => x.id === b.getAttribute('data-pay-rec'));
      if (!r) return;
      addTransaction(profile, {
        type: 'expense',
        amount: r.amount,
        categoryId: r.categoryId,
        walletId: r.walletId || profile.wallets[0]?.id,
        date: toIsoDate(),
        note: r.title
      });
      showToast(`Tagihan "${r.title}" berhasil dicatat!`);
      renderAll();
    });
  });
}

function renderAset(profile) {
  const totalAssetVal = profile.assets.reduce((s, a) => s + a.value, 0);
  viewEl.innerHTML = `
    <div class="card card-dark" style="margin-bottom:16px;">
      <div class="card-header" style="margin-bottom:0;">
        <div>
          <div class="kpi-label">Portofolio Investasi & Aset</div>
          <div class="kpi-value tnum">${formatHeroRpHtml(totalAssetVal)}</div>
        </div>
        <button id="btn-add-asset" class="btn-brand" type="button">+ Tambah Aset</button>
      </div>
    </div>

    <div class="card">
      <div class="tx-list">
        ${profile.assets.length ? profile.assets.map((a) => `
          <div class="tx-row" style="cursor:default;">
            <div class="tx-emoji">📈</div>
            <div class="tx-info">
              <div class="tx-title">${escapeHtml(a.name)}</div>
              <div class="tx-sub">${escapeHtml(a.ticker)} · ${escapeHtml(a.unit)}</div>
            </div>
            <div style="text-align:right;">
              <div class="tx-amt">${formatRp(a.value)}</div>
              <div style="font-size:12px;" class="${a.changePct >= 0 ? 'ticker-up' : 'ticker-down'}">${a.changePct >= 0 ? '▲' : '▼'} ${Math.abs(a.changePct)}%</div>
            </div>
          </div>
        `).join('') : '<div class="muted">Belum ada aset tercatat.</div>'}
      </div>
    </div>
  `;

  document.getElementById('btn-add-asset')?.addEventListener('click', openAddAssetModal);
}

function renderSavvyView(profile) {
  viewEl.innerHTML = `
    <div class="card savvy-box">
      <div class="card-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="pill-brand">✨ Savvy AI</span>
          <span class="muted" style="font-size:12.5px;">Asisten keuangan lokal · cepat & privat</span>
        </div>
      </div>

      <div class="chip-row" style="margin-bottom:10px;">
        <button class="chip" data-savvy-prompt="Bulan ini aku boros di mana?" type="button">Bulan ini aku boros di mana?</button>
        <button class="chip" data-savvy-prompt="Hari ini aman jajan berapa?" type="button">Hari ini aman jajan berapa?</button>
        <button class="chip" data-savvy-prompt="Berapa skor kesehatanku?" type="button">Skor keuanganku?</button>
        <button class="chip" data-savvy-prompt="Kopi kenangan 28rb" type="button">Coba: "Kopi kenangan 28rb"</button>
      </div>

      <div id="savvy-messages" class="savvy-messages">
        ${savvyMessages.map((m, idx) => `
          <div class="msg-bubble ${m.sender === 'user' ? 'msg-user' : 'msg-ai'}">
            <div>${escapeHtml(m.text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>').replace(/\n/g, '<br/>')}</div>
            ${m.draftTx && !m.confirmed ? `
              <div class="ai-action-card">
                <div style="font-weight:700;margin-bottom:6px;">${escapeHtml(m.summaryLine)}</div>
                <button class="btn-brand" style="padding:7px 14px;font-size:12.5px;" data-confirm-ai-tx="${idx}" type="button">✓ Simpan Transaksi</button>
              </div>
            ` : ''}
            ${m.confirmed ? `<div style="margin-top:6px;font-size:12px;color:var(--pos);font-weight:700;">✓ Tersimpan ke buku kas</div>` : ''}
          </div>
        `).join('')}
      </div>

      <form id="savvy-form" class="savvy-input-row">
        <input id="savvy-input" type="text" placeholder='Tanya Savvy atau ketik "makan siang 45rb"...' autocomplete="off" />
        <button class="btn-brand" type="submit">Kirim</button>
      </form>
    </div>
  `;

  const msgBox = document.getElementById('savvy-messages');
  msgBox.scrollTop = msgBox.scrollHeight;

  document.querySelectorAll('[data-savvy-prompt]').forEach((b) => {
    b.addEventListener('click', () => submitSavvyText(b.getAttribute('data-savvy-prompt'), profile));
  });
  document.getElementById('savvy-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('savvy-input');
    if (inp.value.trim()) {
      submitSavvyText(inp.value, profile);
    }
  });
  document.querySelectorAll('[data-confirm-ai-tx]').forEach((b) => {
    b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-confirm-ai-tx'));
      const item = savvyMessages[idx];
      if (item && item.draftTx && !item.confirmed) {
        addTransaction(profile, item.draftTx);
        item.confirmed = true;
        showToast('Transaksi dari Savvy tersimpan!');
        renderAll();
      }
    });
  });
}

function submitSavvyText(text, profile) {
  savvyMessages.push({ sender: 'user', text });
  const reply = answerSavvyQuery(text, profile, currentYear, currentMonth);
  savvyMessages.push({ sender: 'ai', ...reply });
  renderSavvyView(profile);
}

function renderPengaturan(profile) {
  viewEl.innerHTML = `
    <div class="bento-grid">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Backup & Data Lokal</h2></div>
        <p class="muted" style="margin-top:0;">Semua data tersimpan aman di perangkatmu (localStorage) dan tetap bekerja walau offline.</p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button id="btn-export-json" class="btn-brand" type="button">⬇ Backup JSON</button>
          <label class="chip" style="cursor:pointer;padding:10px 16px;">
            ⬆ Pulihkan JSON
            <input id="input-import-json" type="file" accept="application/json" class="hidden" />
          </label>
          <button id="btn-export-csv-2" class="chip" style="padding:10px 16px;" type="button">📄 Export CSV</button>
          <button id="btn-reset-data" class="chip" style="padding:10px 16px;color:var(--neg);" type="button">♻️ Reset Semua Data</button>
        </div>
      </div>

      <div class="card card-dark">
        <div class="card-header"><h2 class="card-title">📲 Pasang di Handphone (PWA)</h2></div>
        <p style="color:#ccc;font-size:13.5px;line-height:1.55;">
          <strong>Android (Chrome):</strong> Ketuk menu <strong>⋮</strong> di kanan atas → pilih <strong>Tambahkan ke Layar Utama / Install App</strong>.<br/><br/>
          <strong>iPhone (Safari):</strong> Ketuk ikon <strong>Bagikan (Share)</strong> di bawah → pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
        </p>
      </div>
    </div>
  `;

  document.getElementById('btn-export-json').addEventListener('click', () => {
    downloadFile(`savvr-backup-${toIsoDate()}.json`, JSON.stringify(state, null, 2), 'application/json');
    showToast('Backup JSON berhasil diunduh');
  });
  document.getElementById('btn-export-csv-2').addEventListener('click', () => exportCsv(profile));
  document.getElementById('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed?.profiles) {
          state = parsed;
          saveState(state);
          showToast('Data berhasil dipulihkan!');
          renderAll();
        }
      } catch {
        showToast('File JSON tidak valid');
      }
    };
    reader.readAsText(file);
  });
  document.getElementById('btn-reset-data').addEventListener('click', () => {
    state = resetState();
    showToast('Semua data berhasil dikosongkan');
    renderAll();
  });
}

/* ---------- TRANSACTION MUTATIONS ---------- */
function addTransaction(profile, txData) {
  const tx = {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...txData
  };
  applyWalletDelta(profile, tx, 1);
  profile.transactions.unshift(tx);
  profile.streak = (profile.streak || 0) + 1;
  saveState(state);
}

function applyWalletDelta(profile, tx, sign) {
  const wallet = profile.wallets.find((w) => w.id === tx.walletId);
  if (wallet) {
    if (tx.type === 'expense') wallet.balance -= sign * tx.amount;
    if (tx.type === 'income') wallet.balance += sign * tx.amount;
    if (tx.type === 'transfer') wallet.balance -= sign * tx.amount;
  }
  if (tx.type === 'transfer' && tx.toWalletId) {
    const toW = profile.wallets.find((w) => w.id === tx.toWalletId);
    if (toW) toW.balance += sign * tx.amount;
  }
}

function deleteTransaction(profile, txId) {
  const idx = profile.transactions.findIndex((t) => t.id === txId);
  if (idx === -1) return;
  const [tx] = profile.transactions.splice(idx, 1);
  applyWalletDelta(profile, tx, -1);
  saveState(state);
}

/* ---------- MODALS ---------- */
function closeModal() {
  modalRoot.classList.add('hidden');
  modalRoot.innerHTML = '';
}

function openTxModal(prefill = {}) {
  const profile = getProfile();
  const existingTx = prefill.editId ? profile.transactions.find((t) => t.id === prefill.editId) : null;

  let txType = existingTx?.type || prefill.type || 'expense';
  let expr = existingTx ? String(existingTx.amount) : '';
  let categoryId = existingTx?.categoryId || (txType === 'income' ? 'gaji' : 'makan');
  let walletId = existingTx?.walletId || prefill.walletId || profile.wallets[0]?.id;
  let toWalletId = existingTx?.toWalletId || profile.wallets[1]?.id || profile.wallets[0]?.id;
  let date = existingTx?.date || prefill.date || toIsoDate();
  let note = existingTx?.note || '';

  function renderModal() {
    const cats = txType === 'income' ? CATEGORIES.income : CATEGORIES.expense;
    if (!cats.some((c) => c.id === categoryId)) categoryId = cats[0].id;
    const computedAmt = evaluateMathExpr(expr);
    const hasOp = /[+\-*/×÷]/.test(expr);

    modalRoot.innerHTML = `
      <div class="modal-sheet dark-entry">
        <div class="entry-header">
          <strong style="font-size:16px;">${existingTx ? 'Edit transaksi' : 'Catat transaksi'}</strong>
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="btn-voice-tx" class="icon-btn" style="background:#232323;border-color:#333;color:#fff;" type="button" title="Catat pakai suara">🎙️</button>
            <button id="btn-smart-paste" class="icon-btn" style="background:#232323;border-color:#333;color:#fff;" type="button" title="Ketik cepat misal: kopi 28rb">✨</button>
            <button id="btn-close-modal" class="icon-btn" style="background:#232323;border-color:#333;color:#fff;" type="button">✕</button>
          </div>
        </div>

        <div class="entry-seg">
          <button type="button" data-tx-type="expense" class="${txType === 'expense' ? 'active' : ''}">Keluar</button>
          <button type="button" data-tx-type="income" class="${txType === 'income' ? 'active' : ''}">Masuk</button>
          <button type="button" data-tx-type="transfer" class="${txType === 'transfer' ? 'active' : ''}">Transfer</button>
        </div>

        <div class="amount-display">
          <div class="amount-main">
            <span>${formatRp(computedAmt)}</span>
            <span class="amount-cursor"></span>
          </div>
          ${hasOp ? `<div><span class="expr-pill">${escapeHtml(expr)}</span></div>` : ''}
        </div>

        ${txType !== 'transfer' ? `
          <div class="cat-scroll">
            ${cats.map((c) => `
              <button type="button" class="cat-pill ${categoryId === c.id ? 'active' : ''}" data-cat-id="${c.id}">
                <span>${c.emoji}</span>
                <span>${escapeHtml(c.name)}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div class="entry-fields">
          <select id="tx-wallet-sel" class="dark-field">
            ${profile.wallets.map((w) => `<option value="${w.id}" ${walletId === w.id ? 'selected' : ''}>${w.emoji} ${escapeHtml(w.name)}</option>`).join('')}
          </select>
          ${txType === 'transfer' ? `
            <select id="tx-towallet-sel" class="dark-field">
              ${profile.wallets.map((w) => `<option value="${w.id}" ${toWalletId === w.id ? 'selected' : ''}>Ke: ${w.emoji} ${escapeHtml(w.name)}</option>`).join('')}
            </select>
          ` : `
            <input id="tx-date-inp" class="dark-field" type="date" value="${date}" />
          `}
          <input id="tx-note-inp" class="dark-field full" type="text" placeholder="Catatan (misal: Makan siang, QRIS Kopi)" value="${escapeHtml(note)}" />
        </div>

        <div class="keypad-grid">
          ${['7','8','9','÷','4','5','6','×','1','2','3','-','0','000','⌫','+'].map((k) => {
            const cls = ['÷','×','-','+'].includes(k) ? 'op' : '';
            return `<button type="button" class="key-btn ${cls}" data-key="${k}">${k}</button>`;
          }).join('')}
        </div>

        <div class="entry-footer-btns">
          ${existingTx ? `<button id="btn-delete-tx" class="btn-ghost-dark" style="color:#ff6b70;" type="button">Hapus</button>` : `<button id="btn-save-more" class="btn-ghost-dark" type="button">Simpan & lagi</button>`}
          <button id="btn-save-tx" class="btn-brand grow" type="button">${existingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}</button>
        </div>
      </div>
    `;

    modalRoot.classList.remove('hidden');
    bindModalEvents();
  }

  function bindModalEvents() {
    document.getElementById('btn-close-modal').addEventListener('click', closeModal);
    document.querySelectorAll('[data-tx-type]').forEach((b) => {
      b.addEventListener('click', () => {
        txType = b.getAttribute('data-tx-type');
        renderModal();
      });
    });
    document.querySelectorAll('[data-cat-id]').forEach((b) => {
      b.addEventListener('click', () => {
        categoryId = b.getAttribute('data-cat-id');
        renderModal();
      });
    });
    document.getElementById('tx-wallet-sel').addEventListener('change', (e) => { walletId = e.target.value; });
    document.getElementById('tx-towallet-sel')?.addEventListener('change', (e) => { toWalletId = e.target.value; });
    document.getElementById('tx-date-inp')?.addEventListener('change', (e) => { date = e.target.value; });
    document.getElementById('tx-note-inp').addEventListener('input', (e) => { note = e.target.value; });

    document.querySelectorAll('[data-key]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.getAttribute('data-key');
        if (k === '⌫') {
          expr = expr.slice(0, -1);
        } else if (['÷', '×', '-', '+'].includes(k)) {
          if (expr && !/[+\-×÷]$/.test(expr)) expr += k;
        } else {
          expr += k;
        }
        renderModal();
      });
    });

    document.getElementById('btn-smart-paste').addEventListener('click', () => {
      const sample = window.prompt('Ketik catatan cepat (contoh: "makan siang 45rb" atau "kopi 28k"):');
      if (!sample) return;
      const parsed = parseNaturalTransaction(sample, profile);
      if (parsed) {
        txType = parsed.type;
        expr = String(parsed.amount);
        categoryId = parsed.categoryId;
        walletId = parsed.walletId;
        note = parsed.note;
        renderModal();
      } else {
        showToast('Nominal tidak ditemukan. Contoh: "bakso 25rb"');
      }
    });

    document.getElementById('btn-voice-tx').addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showToast('Browser ini belum mendukung dikte suara. Gunakan ✨ ketik cepat.');
        return;
      }
      const rec = new SpeechRec();
      rec.lang = 'id-ID';
      showToast('Mendengarkan... ucapkan misal "makan siang 45 ribu"');
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const parsed = parseNaturalTransaction(transcript, profile);
        if (parsed) {
          txType = parsed.type;
          expr = String(parsed.amount);
          categoryId = parsed.categoryId;
          note = parsed.note;
          renderModal();
        }
      };
      rec.onerror = () => showToast('Gagal menangkap suara');
      rec.start();
    });

    function commitSave(keepOpen) {
      const amount = evaluateMathExpr(expr);
      if (amount <= 0) {
        showToast('Masukkan nominal lebih dari Rp 0');
        return;
      }
      if (txType === 'transfer' && walletId === toWalletId) {
        showToast('Pilih dompet tujuan yang berbeda');
        return;
      }
      if (existingTx) {
        deleteTransaction(profile, existingTx.id);
      }
      addTransaction(profile, {
        type: txType,
        amount,
        categoryId: txType === 'transfer' ? 'transfer' : categoryId,
        walletId,
        toWalletId: txType === 'transfer' ? toWalletId : undefined,
        date,
        note: note.trim()
      });
      showToast(existingTx ? 'Transaksi diperbarui!' : 'Transaksi dicatat!');
      renderAll();
      if (keepOpen) {
        expr = '';
        note = '';
        renderModal();
      } else {
        closeModal();
      }
    }

    document.getElementById('btn-save-tx').addEventListener('click', () => commitSave(false));
    document.getElementById('btn-save-more')?.addEventListener('click', () => commitSave(true));
    document.getElementById('btn-delete-tx')?.addEventListener('click', () => {
      deleteTransaction(profile, existingTx.id);
      closeModal();
      showToast('Transaksi dihapus');
      renderAll();
    });
  }

  renderModal();
}

function openModeModal() {
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header">
        <h2 class="card-title">Ganti Mode Workspace</h2>
        <button id="m-close" class="icon-btn" type="button">✕</button>
      </div>
      <div class="stack-col" style="gap:10px;">
        ${[
          { id: 'personal', title: 'Personal', desc: 'Keuangan pribadi, tabungan, dan investasi harian', badge: 'Utama' },
          { id: 'couple', title: 'Couple', desc: 'Rekening bersama, rumah tangga & target berdua', badge: 'DUO' },
          { id: 'bisnis', title: 'Bisnis', desc: 'Omzet usaha, kas operasional & piutang klien', badge: 'BIZ' }
        ].map((m) => `
          <button type="button" class="card" data-pick-mode="${m.id}" style="text-align:left;border:${state.mode === m.id ? '2px solid var(--fg)' : '1px solid var(--line)'};">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>${m.title}</strong>
              <span class="pill-brand">${m.badge}</span>
            </div>
            <div class="muted" style="font-size:12.5px;margin-top:4px;">${m.desc}</div>
          </button>
        `).join('')}
      </div>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.querySelectorAll('[data-pick-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      state.mode = b.getAttribute('data-pick-mode');
      saveState(state);
      closeModal();
      renderAll();
      showToast(`Beralih ke mode ${MODE_LABELS[state.mode].name}`);
    });
  });
}

function openMoreDrawer() {
  const extraItems = NAV_ITEMS.filter((n) => !['beranda', 'dompet', 'laporan'].includes(n.id));
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header">
        <h2 class="card-title">Menu Lainnya</h2>
        <button id="m-close" class="icon-btn" type="button">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        ${extraItems.map((i) => `
          <button type="button" class="card" data-more-nav="${i.id}" style="padding:14px 8px;text-align:center;">
            <div style="font-size:22px;margin-bottom:4px;">${i.icon}</div>
            <div style="font-size:12px;font-weight:700;">${i.label}</div>
          </button>
        `).join('')}
      </div>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.querySelectorAll('[data-more-nav]').forEach((b) => {
    b.addEventListener('click', () => {
      closeModal();
      navigateTo(b.getAttribute('data-more-nav'));
    });
  });
}

function openAddWalletModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header">
        <h2 class="card-title">Tambah Dompet Baru</h2>
        <button id="m-close" class="icon-btn" type="button">✕</button>
      </div>
      <form id="f-wallet" class="form-stack">
        <div class="form-group"><label>Nama Dompet</label><input id="w-name" class="input-light" required placeholder="Misal: BCA Tabungan / GoPay" /></div>
        <div class="form-group"><label>Jenis</label>
          <select id="w-type" class="input-light">
            <option>Bank</option><option>E-Wallet</option><option>Tunai</option><option>Emas</option><option>Saham</option><option>Kripto</option>
          </select>
        </div>
        <div class="form-group"><label>Saldo Awal (Rp)</label><input id="w-bal" class="input-light" type="number" value="0" required /></div>
        <div class="form-group"><label>Warna Kartu</label>
          <select id="w-color" class="input-light">
            <option value="#d4ff00|1|🏦">Electric Lime (SAVVR)</option>
            <option value="#00aed6|1|💎">Cyan Biru</option>
            <option value="#6d5dfc|0|📱">Violet E-Wallet</option>
            <option value="#2fa36b|0|💵">Emerald Tunai</option>
            <option value="#d9a521|1|🪙">Emas</option>
            <option value="#e5533d|0|📈">Coral Saham</option>
          </select>
        </div>
        <button class="btn-brand" type="submit">Simpan Dompet</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-wallet').addEventListener('submit', (e) => {
    e.preventDefault();
    const [color, darkFlag, emoji] = document.getElementById('w-color').value.split('|');
    profile.wallets.push({
      id: `w-${Date.now()}`,
      name: document.getElementById('w-name').value.trim(),
      type: document.getElementById('w-type').value,
      balance: Number(document.getElementById('w-bal').value) || 0,
      color,
      darkText: darkFlag === '1',
      emoji
    });
    saveState(state);
    closeModal();
    showToast('Dompet ditambahkan!');
    renderAll();
  });
}

function openAddBudgetModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header">
        <h2 class="card-title">Atur Anggaran Kategori</h2>
        <button id="m-close" class="icon-btn" type="button">✕</button>
      </div>
      <form id="f-budget" class="form-stack">
        <div class="form-group"><label>Kategori</label>
          <select id="b-cat" class="input-light">
            ${CATEGORIES.expense.map((c) => `<option value="${c.id}">${c.emoji} ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Kelompok 50/30/20</label>
          <select id="b-group" class="input-light">
            <option value="needs">Kebutuhan (50%)</option>
            <option value="wants">Keinginan (30%)</option>
            <option value="savings">Tabungan (20%)</option>
          </select>
        </div>
        <div class="form-group"><label>Batas Anggaran Bulanan (Rp)</label><input id="b-limit" class="input-light" type="number" value="500000" required /></div>
        <button class="btn-brand" type="submit">Simpan Anggaran</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-budget').addEventListener('submit', (e) => {
    e.preventDefault();
    const categoryId = document.getElementById('b-cat').value;
    const group = document.getElementById('b-group').value;
    const limit = Number(document.getElementById('b-limit').value) || 0;
    const existing = profile.budgets.find((b) => b.categoryId === categoryId);
    if (existing) {
      existing.limit = limit;
      existing.group = group;
    } else {
      profile.budgets.push({ id: `b-${Date.now()}`, categoryId, limit, group });
    }
    saveState(state);
    closeModal();
    showToast('Anggaran disimpan!');
    renderAll();
  });
}

function openAddGoalModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header"><h2 class="card-title">Target Tabungan Baru</h2><button id="m-close" class="icon-btn" type="button">✕</button></div>
      <form id="f-goal" class="form-stack">
        <div class="form-group"><label>Nama Target</label><input id="g-name" class="input-light" required placeholder="Misal: Dana Nikah / Beli Motor" /></div>
        <div class="form-group"><label>Emoji</label><input id="g-emoji" class="input-light" value="🎯" /></div>
        <div class="form-group"><label>Nominal Target (Rp)</label><input id="g-target" class="input-light" type="number" value="5000000" required /></div>
        <div class="form-group"><label>Deadline</label><input id="g-date" class="input-light" type="date" value="${toIsoDate(Date.now() + 180 * 86400000)}" /></div>
        <button class="btn-brand" type="submit">Simpan Target</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-goal').addEventListener('submit', (e) => {
    e.preventDefault();
    profile.goals.push({
      id: `g-${Date.now()}`,
      name: document.getElementById('g-name').value.trim(),
      emoji: document.getElementById('g-emoji').value.trim() || '🎯',
      target: Number(document.getElementById('g-target').value) || 1000000,
      saved: 0,
      deadline: document.getElementById('g-date').value
    });
    saveState(state);
    closeModal();
    renderAll();
  });
}

function openAddDebtModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header"><h2 class="card-title">Catat Hutang / Piutang</h2><button id="m-close" class="icon-btn" type="button">✕</button></div>
      <form id="f-debt" class="form-stack">
        <div class="form-group"><label>Jenis</label><select id="d-kind" class="input-light"><option value="piutang">Piutang (Orang berhutang ke saya)</option><option value="hutang">Hutang (Saya berhutang)</option></select></div>
        <div class="form-group"><label>Nama Orang / Pihak</label><input id="d-person" class="input-light" required /></div>
        <div class="form-group"><label>Nominal (Rp)</label><input id="d-amt" class="input-light" type="number" required /></div>
        <div class="form-group"><label>Catatan</label><input id="d-note" class="input-light" placeholder="Misal: Talangan makan" /></div>
        <div class="form-group"><label>Jatuh Tempo</label><input id="d-due" class="input-light" type="date" value="${toIsoDate(Date.now() + 7 * 86400000)}" /></div>
        <button class="btn-brand" type="submit">Simpan</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-debt').addEventListener('submit', (e) => {
    e.preventDefault();
    profile.debts.push({
      id: `d-${Date.now()}`,
      kind: document.getElementById('d-kind').value,
      person: document.getElementById('d-person').value.trim(),
      amount: Number(document.getElementById('d-amt').value) || 0,
      note: document.getElementById('d-note').value.trim(),
      due: document.getElementById('d-due').value,
      settled: false
    });
    saveState(state);
    closeModal();
    renderAll();
  });
}

function openAddRecurringModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header"><h2 class="card-title">Tagihan Rutin Baru</h2><button id="m-close" class="icon-btn" type="button">✕</button></div>
      <form id="f-rec" class="form-stack">
        <div class="form-group"><label>Nama Tagihan</label><input id="r-title" class="input-light" required placeholder="Misal: Internet Indihome" /></div>
        <div class="form-group"><label>Nominal (Rp)</label><input id="r-amt" class="input-light" type="number" required /></div>
        <div class="form-group"><label>Tanggal Tagih Tiap Bulan (1-28)</label><input id="r-day" class="input-light" type="number" min="1" max="28" value="15" /></div>
        <button class="btn-brand" type="submit">Simpan</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-rec').addEventListener('submit', (e) => {
    e.preventDefault();
    profile.recurring.push({
      id: `r-${Date.now()}`,
      title: document.getElementById('r-title').value.trim(),
      emoji: '🔄',
      amount: Number(document.getElementById('r-amt').value) || 0,
      dayOfMonth: Number(document.getElementById('r-day').value) || 1,
      walletId: profile.wallets[0]?.id,
      categoryId: 'tagihan'
    });
    saveState(state);
    closeModal();
    renderAll();
  });
}

function openAddAssetModal() {
  const profile = getProfile();
  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="card-header"><h2 class="card-title">Tambah Aset Investasi</h2><button id="m-close" class="icon-btn" type="button">✕</button></div>
      <form id="f-asset" class="form-stack">
        <div class="form-group"><label>Nama Aset</label><input id="a-name" class="input-light" required placeholder="Misal: Emas Antam / Saham BBRI" /></div>
        <div class="form-group"><label>Ticker & Unit</label><input id="a-unit" class="input-light" placeholder="Misal: 5 gr / 10 lot" /></div>
        <div class="form-group"><label>Nilai Saat Ini (Rp)</label><input id="a-val" class="input-light" type="number" required /></div>
        <button class="btn-brand" type="submit">Simpan Aset</button>
      </form>
    </div>
  `;
  modalRoot.classList.remove('hidden');
  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('f-asset').addEventListener('submit', (e) => {
    e.preventDefault();
    profile.assets.push({
      id: `a-${Date.now()}`,
      name: document.getElementById('a-name').value.trim(),
      ticker: 'ASET',
      unit: document.getElementById('a-unit').value.trim() || '1 unit',
      value: Number(document.getElementById('a-val').value) || 0,
      changePct: 0.5
    });
    saveState(state);
    closeModal();
    renderAll();
  });
}

/* ---------- EXPORT HELPERS ---------- */
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv(profile) {
  const header = 'Tanggal,Jenis,Kategori,Dompet,Nominal,Catatan\n';
  const rows = profile.transactions.map((t) => {
    const cat = t.type === 'transfer' ? 'Transfer' : getCategoryMeta(t.categoryId).name;
    const w = profile.wallets.find((x) => x.id === t.walletId)?.name || '';
    const note = `"${String(t.note || '').replace(/"/g, '""')}"`;
    return `${t.date},${t.type},"${cat}","${w}",${t.amount},${note}`;
  }).join('\n');
  downloadFile(`savvr-transaksi-${toIsoDate()}.csv`, header + rows, 'text/csv;charset=utf-8;');
  showToast('File CSV berhasil diunduh');
}

/* ---------- GLOBAL EVENT DELEGATION & BOOTSTRAP ---------- */
document.addEventListener('click', (e) => {
  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) {
    const dest = navBtn.getAttribute('data-nav');
    if (dest === 'lainnya') {
      openMoreDrawer();
    } else {
      navigateTo(dest);
    }
    return;
  }

  const gotoBtn = e.target.closest('[data-goto]');
  if (gotoBtn) {
    navigateTo(gotoBtn.getAttribute('data-goto'));
    return;
  }

  const quickCatW = e.target.closest('[data-quick-cat-wallet]');
  if (quickCatW) {
    e.stopPropagation();
    openTxModal({ walletId: quickCatW.getAttribute('data-quick-cat-wallet') });
    return;
  }

  const quickTrfW = e.target.closest('[data-quick-trf-wallet]');
  if (quickTrfW) {
    e.stopPropagation();
    openTxModal({ type: 'transfer', walletId: quickTrfW.getAttribute('data-quick-trf-wallet') });
    return;
  }

  const walletCard = e.target.closest('[data-wallet-id]');
  if (walletCard) {
    txFilterWallet = walletCard.getAttribute('data-wallet-id');
    txFilterType = 'all';
    navigateTo('transaksi');
    return;
  }

  const txRow = e.target.closest('[data-tx-id]');
  if (txRow) {
    openTxModal({ editId: txRow.getAttribute('data-tx-id') });
    return;
  }

  if (e.target === modalRoot) {
    closeModal();
  }
});

document.getElementById('btn-add-tx-sidebar').addEventListener('click', () => openTxModal());
document.getElementById('btn-add-tx-dock').addEventListener('click', () => openTxModal());
document.getElementById('btn-transfer-sidebar').addEventListener('click', () => openTxModal({ type: 'transfer' }));

document.getElementById('btn-mode-sidebar').addEventListener('click', openModeModal);
document.getElementById('btn-mode-mobile').addEventListener('click', openModeModal);

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState(state);
  applyThemeAndMode();
}
document.getElementById('btn-theme-sidebar').addEventListener('click', toggleTheme);
document.getElementById('btn-theme-top').addEventListener('click', toggleTheme);

document.getElementById('btn-savvy-sidebar').addEventListener('click', () => navigateTo('savvy'));
document.getElementById('btn-savvy-top').addEventListener('click', () => navigateTo('savvy'));
document.getElementById('btn-settings-sidebar').addEventListener('click', () => navigateTo('pengaturan'));

document.getElementById('btn-prev-month').addEventListener('click', () => {
  currentMonth -= 1;
  if (currentMonth < 0) { currentMonth = 11; currentYear -= 1; }
  renderAll();
});
document.getElementById('btn-next-month').addEventListener('click', () => {
  currentMonth += 1;
  if (currentMonth > 11) { currentMonth = 0; currentYear += 1; }
  renderAll();
});

const searchInput = document.getElementById('global-search');
searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  if (activeView !== 'transaksi' && searchQuery.trim().length > 0) {
    activeView = 'transaksi';
  }
  renderAll();
});

document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    openTxModal();
  } else if (e.key === '/') {
    e.preventDefault();
    searchInput.focus();
  } else if (e.key === 'Escape') {
    closeModal();
  }
});

// PWA Install Prompt & Service Worker
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.getElementById('install-banner').classList.remove('hidden');
});

document.getElementById('btn-install-pwa').addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('install-banner').classList.add('hidden');
});

document.getElementById('btn-dismiss-install').addEventListener('click', () => {
  document.getElementById('install-banner').classList.add('hidden');
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

renderAll();
