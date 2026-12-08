import { formatRp, toIsoDate } from './format.js';
import { CATEGORIES, getCategoryMeta } from './storage.js';

/**
 * Parses natural Indonesian expense text like:
 * "kopi kenangan 28rb" or "makan siang 45.000 pakai e-wallet" or "gaji 10jt"
 */
export function parseNaturalTransaction(text, profile) {
  const raw = text.trim();
  const lower = raw.toLowerCase();

  // Extract amount: supports 45rb, 45k, 1.5jt, 45.000, 45000
  const amtMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)?/);
  if (!amtMatch) return null;

  let numStr = amtMatch[1];
  const unit = amtMatch[2] || '';
  if (unit) {
    numStr = numStr.replace(',', '.');
  } else {
    numStr = numStr.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
  }

  let amount = parseFloat(numStr);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (unit === 'rb' || unit === 'ribu' || unit === 'k') amount *= 1000;
  if (unit === 'jt' || unit === 'juta') amount *= 1000000;
  amount = Math.round(amount);

  const isIncome = /(gaji|masuk|terima|bonus|omzet|jual|dividen|dapat)/.test(lower);
  const type = isIncome ? 'income' : 'expense';

  let categoryId = isIncome ? 'lain_masuk' : 'lainnya';
  if (isIncome) {
    if (/gaji/.test(lower)) categoryId = 'gaji';
    else if (/bonus|thr/.test(lower)) categoryId = 'bonus';
    else if (/freelance|omzet|proyek|jual/.test(lower)) categoryId = 'freelance';
  } else {
    if (/kopi|kenangan|starbucks|janji jiwa|boba|teh|jajan/.test(lower)) categoryId = 'kopi';
    else if (/makan|nasi|bakso|mie|sarapan|siang|malam|warteg|soto/.test(lower)) categoryId = 'makan';
    else if (/ojek|gojek|grab|bensin|parkir|tol|kereta|mrt|bus/.test(lower)) categoryId = 'transport';
    else if (/listrik|pln|air|wifi|internet|pulsa|paket|tagihan/.test(lower)) categoryId = 'tagihan';
    else if (/belanja|tokopedia|shopee|baju|sepatu|minimarket|indomaret|alfamart/.test(lower)) categoryId = 'belanja';
    else if (/bioskop|nonton|netflix|spotify|game/.test(lower)) categoryId = 'hiburan';
    else if (/obat|dokter|apotek|klinik/.test(lower)) categoryId = 'kesehatan';
    else if (/nabung|tabungan/.test(lower)) categoryId = 'tabungan';
  }

  let wallet = profile.wallets[0];
  for (const w of profile.wallets) {
    const wLower = w.name.toLowerCase();
    if (lower.includes(wLower) || (lower.includes('gopay') && wLower.includes('wallet')) || (lower.includes('ovo') && wLower.includes('wallet')) || (lower.includes('dana') && wLower.includes('wallet')) || (lower.includes('cash') && wLower.includes('tunai'))) {
      wallet = w;
      break;
    }
  }

  const note = raw.replace(amtMatch[0], '').replace(/\b(pakai|lewat|via|dari|rp)\b/gi, '').trim() || getCategoryMeta(categoryId).name;

  return {
    type,
    amount,
    categoryId,
    walletId: wallet?.id || profile.wallets[0]?.id,
    date: toIsoDate(),
    note: note.charAt(0).toUpperCase() + note.slice(1)
  };
}

export function computeMonthlyMetrics(profile, year, monthIdx) {
  const ym = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const monthTx = profile.transactions.filter((t) => (t.date || '').startsWith(ym));

  let expense = 0;
  let income = 0;
  const byCategory = {};

  for (const t of monthTx) {
    if (t.type === 'expense') {
      expense += t.amount;
      byCategory[t.categoryId] = (byCategory[t.categoryId] || 0) + t.amount;
    } else if (t.type === 'income') {
      income += t.amount;
    }
  }

  const totalBudget = profile.budgets.reduce((s, b) => s + b.limit, 0);
  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === monthIdx;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const remainingDays = isCurrentMonth ? Math.max(1, daysInMonth - now.getDate() + 1) : daysInMonth;

  const remainingBudget = Math.max(0, totalBudget - expense);
  const safeDaily = Math.floor(remainingBudget / remainingDays);

  // Health score 0-100 (0 when no transactions recorded yet)
  let healthScore = 0;
  if (monthTx.length > 0) {
    const savingsRate = income > 0 ? Math.max(0, (income - expense) / income) : 0.2;
    const budgetDiscipline = totalBudget > 0 ? Math.max(0, 1 - Math.max(0, expense - totalBudget) / totalBudget) : 1;
    healthScore = Math.min(99, Math.max(35, Math.round(50 + savingsRate * 32 + budgetDiscipline * 18)));
  }

  return {
    monthTx,
    expense,
    income,
    netFlow: income - expense,
    byCategory,
    totalBudget,
    remainingBudget,
    safeDaily,
    remainingDays,
    healthScore
  };
}

export function answerSavvyQuery(query, profile, year, monthIdx) {
  const q = query.trim().toLowerCase();
  const metrics = computeMonthlyMetrics(profile, year, monthIdx);

  // Check if user wants to log a transaction via chat
  const parsed = parseNaturalTransaction(query, profile);
  if (parsed && !q.includes('berapa') && !q.includes('boros') && !q.includes('skor')) {
    const cat = getCategoryMeta(parsed.categoryId);
    const wallet = profile.wallets.find((w) => w.id === parsed.walletId);
    return {
      text: `Siap! Saya sudah siapkan draf catatan **${parsed.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}** dari pesanmu. Ketuk tombol konfirmasi di bawah untuk menyimpan:`,
      draftTx: parsed,
      summaryLine: `${cat.emoji} ${parsed.note} · ${formatRp(parsed.amount)} · ${wallet?.name || 'Dompet'}`
    };
  }

  if (q.includes('boros') || q.includes('terbesar') || q.includes('mana')) {
    const entries = Object.entries(metrics.byCategory).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      return { text: 'Belum ada pengeluaran tercatat di bulan ini. Yuk mulai catat transaksi pertamamu!' };
    }
    const [topId, topAmt] = entries[0];
    const topCat = getCategoryMeta(topId);
    const overBudgets = profile.budgets.filter((b) => (metrics.byCategory[b.categoryId] || 0) > b.limit);
    let extra = '';
    if (overBudgets.length > 0) {
      const names = overBudgets.map((b) => getCategoryMeta(b.categoryId).name).join(', ');
      extra = `\n\n⚠️ Kategori yang melewati anggaran: **${names}**.`;
    }
    return {
      text: `Pengeluaran terbesarmu bulan ini ada di **${topCat.emoji} ${topCat.name}** sebesar **${formatRp(topAmt)}** (${metrics.expense > 0 ? Math.round((topAmt / metrics.expense) * 100) : 0}% dari total pengeluaran).${extra}`
    };
  }

  if (q.includes('aman') || q.includes('jajan') || q.includes('harian') || q.includes('hari ini')) {
    return {
      text: `Jatah aman belanjamu saat ini adalah **${formatRp(metrics.safeDaily)}/hari** untuk ${metrics.remainingDays} hari tersisa di bulan ini (sisa anggaran **${formatRp(metrics.remainingBudget)}** dari total **${formatRp(metrics.totalBudget)}**).`
    };
  }

  if (q.includes('skor') || q.includes('sehat') || q.includes('kesehatan') || q.includes('evaluasi')) {
    const label = metrics.healthScore >= 80 ? 'Sangat Baik' : metrics.healthScore >= 65 ? 'Cukup Sehat' : 'Perlu Perhatian';
    return {
      text: `Skor kesehatan keuanganmu bulan ini **${metrics.healthScore}/100 (${label})**. Pemasukan **${formatRp(metrics.income)}**, pengeluaran **${formatRp(metrics.expense)}**, dan arus bersih **${formatRp(metrics.netFlow, true)}**.`
    };
  }

  return {
    text: `Total pengeluaranmu bulan ini **${formatRp(metrics.expense)}** dengan jatah aman **${formatRp(metrics.safeDaily)}/hari**.\n\nKamu juga bisa langsung mengetik transaksi seperti *"kopi kenangan 28rb"* atau *"makan siang 45.000 pakai e-wallet"* untuk saya buatkan kartu catatannya!`
  };
}
