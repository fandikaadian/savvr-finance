const STORAGE_KEY = 'savvr_app_state_v2';

export const CATEGORIES = {
  expense: [
    { id: 'makan', name: 'Makan & Minum', emoji: '🍜', group: 'needs' },
    { id: 'kopi', name: 'Kopi & Jajan', emoji: '☕', group: 'wants' },
    { id: 'transport', name: 'Transport', emoji: '🚕', group: 'needs' },
    { id: 'tagihan', name: 'Tagihan & Listrik', emoji: '⚡', group: 'needs' },
    { id: 'belanja', name: 'Belanja', emoji: '🛍️', group: 'wants' },
    { id: 'hiburan', name: 'Hiburan', emoji: '🎬', group: 'wants' },
    { id: 'kesehatan', name: 'Kesehatan', emoji: '💊', group: 'needs' },
    { id: 'tabungan', name: 'Tabungan Rutin', emoji: '🐷', group: 'savings' },
    { id: 'investasi', name: 'Investasi', emoji: '📈', group: 'savings' },
    { id: 'lainnya', name: 'Lainnya', emoji: '🧾', group: 'wants' }
  ],
  income: [
    { id: 'gaji', name: 'Gaji', emoji: '💼' },
    { id: 'bonus', name: 'Bonus & THR', emoji: '🎁' },
    { id: 'freelance', name: 'Freelance / Omzet', emoji: '💻' },
    { id: 'dividen', name: 'Dividen & Bunga', emoji: '📊' },
    { id: 'lain_masuk', name: 'Pemasukan Lain', emoji: '✨' }
  ]
};

function makeCleanPersonal() {
  return {
    wallets: [
      { id: 'w-bank', name: 'Rekening Utama', type: 'Bank', balance: 0, color: '#d4ff00', darkText: true, emoji: '🏦' },
      { id: 'w-ewallet', name: 'E-Wallet', type: 'E-Wallet', balance: 0, color: '#6d5dfc', darkText: false, emoji: '📱' },
      { id: 'w-tunai', name: 'Tunai', type: 'Tunai', balance: 0, color: '#2fa36b', darkText: false, emoji: '💵' }
    ],
    transactions: [],
    budgets: [],
    goals: [],
    debts: [],
    recurring: [],
    assets: [],
    streak: 0,
    paydayDate: 25
  };
}

function makeCleanCouple() {
  return {
    wallets: [
      { id: 'cw1', name: 'Rekening Bersama', type: 'Bank', balance: 0, color: '#ff5c8a', darkText: false, emoji: '💑' },
      { id: 'cw2', name: 'Tunai Bersama', type: 'Tunai', balance: 0, color: '#2fa36b', darkText: false, emoji: '💵' }
    ],
    transactions: [],
    budgets: [],
    goals: [],
    debts: [],
    recurring: [],
    assets: [],
    streak: 0,
    paydayDate: 25
  };
}

function makeCleanBisnis() {
  return {
    wallets: [
      { id: 'bw1', name: 'Kas Operasional', type: 'Bank', balance: 0, color: '#d4ff00', darkText: true, emoji: '🏢' },
      { id: 'bw2', name: 'Kas Tunai', type: 'Tunai', balance: 0, color: '#2fa36b', darkText: false, emoji: '💵' }
    ],
    transactions: [],
    budgets: [],
    goals: [],
    debts: [],
    recurring: [],
    assets: [],
    streak: 0,
    paydayDate: 1
  };
}

export function createInitialState() {
  return {
    theme: 'light',
    mode: 'personal',
    profiles: {
      personal: makeCleanPersonal(),
      couple: makeCleanCouple(),
      bisnis: makeCleanBisnis()
    }
  };
}

export function loadState() {
  try {
    localStorage.removeItem('savvr_app_state_v1');
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.profiles) return createInitialState();
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetState() {
  const fresh = createInitialState();
  saveState(fresh);
  return fresh;
}

export function getCategoryMeta(categoryId) {
  const all = [...CATEGORIES.expense, ...CATEGORIES.income];
  return all.find((c) => c.id === categoryId) || { id: 'lainnya', name: 'Lainnya', emoji: '🧾', group: 'wants' };
}
