import { toIsoDate } from './format.js';

const STORAGE_KEY = 'savvr_app_state_v1';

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

function daysAgo(n) {
  return toIsoDate(Date.now() - n * 86400000);
}

function daysAhead(n) {
  return toIsoDate(Date.now() + n * 86400000);
}

function makePersonalSeed() {
  return {
    wallets: [
      { id: 'w-bank', name: 'Rekening Gaji', type: 'Bank', balance: 18420000, color: '#d4ff00', darkText: true, emoji: '🏦' },
      { id: 'w-tabungan', name: 'Tabungan', type: 'Bank', balance: 15000000, color: '#00aed6', darkText: true, emoji: '💎' },
      { id: 'w-ewallet', name: 'E-Wallet', type: 'E-Wallet', balance: 1284500, color: '#6d5dfc', darkText: false, emoji: '📱' },
      { id: 'w-tunai', name: 'Tunai', type: 'Tunai', balance: 650000, color: '#2fa36b', darkText: false, emoji: '💵' },
      { id: 'w-emas', name: 'Emas · 4 gr', type: 'Emas', balance: 8795500, color: '#d9a521', darkText: true, emoji: '🪙' },
      { id: 'w-saham', name: 'Saham & RD', type: 'Saham', balance: 4600000, color: '#e5533d', darkText: false, emoji: '📈' }
    ],
    transactions: [
      { id: 't1', type: 'expense', amount: 86350, categoryId: 'kopi', walletId: 'w-bank', date: daysAgo(0), note: 'Kopi Senja · QRIS' },
      { id: 't2', type: 'expense', amount: 45000, categoryId: 'makan', walletId: 'w-ewallet', date: daysAgo(0), note: 'Makan siang' },
      { id: 't3', type: 'expense', amount: 23000, categoryId: 'transport', walletId: 'w-ewallet', date: daysAgo(1), note: 'Ojek ke kantor' },
      { id: 't4', type: 'income', amount: 12500000, categoryId: 'gaji', walletId: 'w-bank', date: daysAgo(3), note: 'Gaji bulanan' },
      { id: 't5', type: 'expense', amount: 640000, categoryId: 'belanja', walletId: 'w-bank', date: daysAgo(4), note: 'Sepatu lari' },
      { id: 't6', type: 'expense', amount: 350000, categoryId: 'tagihan', walletId: 'w-bank', date: daysAgo(5), note: 'Token listrik & internet' },
      { id: 't7', type: 'expense', amount: 195000, categoryId: 'hiburan', walletId: 'w-ewallet', date: daysAgo(6), note: 'Nonton bioskop + snack' },
      { id: 't8', type: 'expense', amount: 800000, categoryId: 'tabungan', walletId: 'w-tabungan', date: daysAgo(7), note: 'Setoran tabungan rutin' },
      { id: 't9', type: 'expense', amount: 245000, categoryId: 'makan', walletId: 'w-tunai', date: daysAgo(8), note: 'Belanja dapur mingguan' },
      { id: 't10', type: 'transfer', amount: 500000, walletId: 'w-bank', toWalletId: 'w-ewallet', date: daysAgo(9), note: 'Top up E-Wallet' }
    ],
    budgets: [
      { id: 'b1', categoryId: 'makan', limit: 1100000, group: 'needs' },
      { id: 'b2', categoryId: 'transport', limit: 450000, group: 'needs' },
      { id: 'b3', categoryId: 'tagihan', limit: 600000, group: 'needs' },
      { id: 'b4', categoryId: 'belanja', limit: 600000, group: 'wants' },
      { id: 'b5', categoryId: 'kopi', limit: 300000, group: 'wants' },
      { id: 'b6', categoryId: 'hiburan', limit: 400000, group: 'wants' },
      { id: 'b7', categoryId: 'tabungan', limit: 1000000, group: 'savings' }
    ],
    goals: [
      { id: 'g1', name: 'Liburan Bali', emoji: '🏝️', target: 10000000, saved: 7800000, deadline: daysAhead(90) },
      { id: 'g2', name: 'Dana Darurat 6x', emoji: '🛡️', target: 30000000, saved: 15000000, deadline: daysAhead(240) },
      { id: 'g3', name: 'Upgrade Laptop', emoji: '💻', target: 18000000, saved: 9200000, deadline: daysAhead(120) }
    ],
    debts: [
      { id: 'd1', kind: 'piutang', person: 'Raka Pratama', amount: 450000, note: 'Talangan makan tim', due: daysAhead(5), settled: false },
      { id: 'd2', kind: 'hutang', person: 'Cicilan 0% Kartu', amount: 1250000, note: 'Angsuran bulan ke-4/6', due: daysAhead(7), settled: false }
    ],
    recurring: [
      { id: 'r1', title: 'Listrik & WiFi Rumah', emoji: '⚡', amount: 350000, dayOfMonth: 12, walletId: 'w-bank', categoryId: 'tagihan' },
      { id: 'r2', title: 'Cicilan Laptop', emoji: '💻', amount: 1250000, dayOfMonth: 15, walletId: 'w-bank', categoryId: 'belanja' },
      { id: 'r3', title: 'Langganan Musik & Cloud', emoji: '🎵', amount: 79000, dayOfMonth: 22, walletId: 'w-ewallet', categoryId: 'hiburan' }
    ],
    assets: [
      { id: 'a1', name: 'Logam Mulia Antam', ticker: 'XAU', unit: '4 gr', value: 8795500, changePct: 1.8 },
      { id: 'a2', name: 'BBCA · Bank Central Asia', ticker: 'IDX:BBCA', unit: '3 lot', value: 3120000, changePct: 0.9 },
      { id: 'a3', name: 'Reksa Dana Pasar Uang', ticker: 'RDPU', unit: '1.480 unit', value: 1480000, changePct: 0.4 }
    ],
    streak: 23,
    paydayDate: 25
  };
}

function makeCoupleSeed() {
  return {
    wallets: [
      { id: 'cw1', name: 'Rekening Bersama', type: 'Bank', balance: 24600000, color: '#ff5c8a', darkText: false, emoji: '💑' },
      { id: 'cw2', name: 'Dana Rumah Tangga', type: 'Bank', balance: 6200000, color: '#6d5dfc', darkText: false, emoji: '🏡' },
      { id: 'cw3', name: 'E-Wallet Couple', type: 'E-Wallet', balance: 1450000, color: '#2fa36b', darkText: false, emoji: '📱' }
    ],
    transactions: [
      { id: 'ct1', type: 'income', amount: 16000000, categoryId: 'gaji', walletId: 'cw1', date: daysAgo(2), note: 'Setoran berdua bulan ini' },
      { id: 'ct2', type: 'expense', amount: 780000, categoryId: 'makan', walletId: 'cw2', date: daysAgo(1), note: 'Belanja bulanan supermarket' },
      { id: 'ct3', type: 'expense', amount: 285000, categoryId: 'kopi', walletId: 'cw3', date: daysAgo(0), note: 'Date night dinner' }
    ],
    budgets: [
      { id: 'cb1', categoryId: 'makan', limit: 2500000, group: 'needs' },
      { id: 'cb2', categoryId: 'tagihan', limit: 1500000, group: 'needs' },
      { id: 'cb3', categoryId: 'hiburan', limit: 1000000, group: 'wants' },
      { id: 'cb4', categoryId: 'tabungan', limit: 5000000, group: 'savings' }
    ],
    goals: [
      { id: 'cg1', name: 'DP Rumah Impian', emoji: '🏠', target: 120000000, saved: 54000000, deadline: daysAhead(365) }
    ],
    debts: [],
    recurring: [
      { id: 'cr1', title: 'IPL & Internet Rumah', emoji: '🏡', amount: 650000, dayOfMonth: 10, walletId: 'cw2', categoryId: 'tagihan' }
    ],
    assets: [],
    streak: 14,
    paydayDate: 25
  };
}

function makeBisnisSeed() {
  return {
    wallets: [
      { id: 'bw1', name: 'Kas Operasional', type: 'Bank', balance: 42800000, color: '#d4ff00', darkText: true, emoji: '🏢' },
      { id: 'bw2', name: 'Rekening QRIS Toko', type: 'E-Wallet', balance: 7450000, color: '#00aed6', darkText: true, emoji: '🧾' },
      { id: 'bw3', name: 'Kas Tunai Kasir', type: 'Tunai', balance: 2150000, color: '#2fa36b', darkText: false, emoji: '💵' }
    ],
    transactions: [
      { id: 'bt1', type: 'income', amount: 9450000, categoryId: 'freelance', walletId: 'bw2', date: daysAgo(0), note: 'Omzet penjualan hari ini' },
      { id: 'bt2', type: 'expense', amount: 3200000, categoryId: 'belanja', walletId: 'bw1', date: daysAgo(1), note: 'Restock bahan baku' },
      { id: 'bt3', type: 'expense', amount: 950000, categoryId: 'tagihan', walletId: 'bw1', date: daysAgo(3), note: 'Iklan & operasional' }
    ],
    budgets: [
      { id: 'bb1', categoryId: 'belanja', limit: 15000000, group: 'needs' },
      { id: 'bb2', categoryId: 'tagihan', limit: 4000000, group: 'needs' },
      { id: 'bb3', categoryId: 'tabungan', limit: 8000000, group: 'savings' }
    ],
    goals: [
      { id: 'bg1', name: 'Dana Ekspansi Cabang', emoji: '🚀', target: 80000000, saved: 34000000, deadline: daysAhead(180) }
    ],
    debts: [
      { id: 'bd1', kind: 'piutang', person: 'Invoice PT Nusantara', amount: 4500000, note: 'Termin 14 hari', due: daysAhead(9), settled: false }
    ],
    recurring: [
      { id: 'br1', title: 'Sewa Tempat Usaha', emoji: '🏬', amount: 3500000, dayOfMonth: 1, walletId: 'bw1', categoryId: 'tagihan' }
    ],
    assets: [],
    streak: 19,
    paydayDate: 1
  };
}

export function createInitialState() {
  return {
    theme: 'light',
    mode: 'personal',
    profiles: {
      personal: makePersonalSeed(),
      couple: makeCoupleSeed(),
      bisnis: makeBisnisSeed()
    }
  };
}

export function loadState() {
  try {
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
