export const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

export const DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function formatRp(amount, withSign = false) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n).toLocaleString('id-ID');
  if (withSign) {
    if (n > 0) return `+Rp ${abs}`;
    if (n < 0) return `-Rp ${abs}`;
  }
  return n < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

/**
 * Splits trailing .000 / last 3 digits into muted <small> for SAVVR's signature balance style.
 */
export function formatHeroRpHtml(amount) {
  const n = Math.round(Number(amount) || 0);
  const sign = n < 0 ? '-' : '';
  const formatted = Math.abs(n).toLocaleString('id-ID');
  const lastDot = formatted.lastIndexOf('.');
  if (lastDot !== -1 && formatted.length - lastDot === 4) {
    const head = formatted.slice(0, lastDot);
    const tail = formatted.slice(lastDot);
    return `${sign}Rp ${head}<small>${tail}</small>`;
  }
  return `${sign}Rp ${formatted}`;
}

export function formatCompactRp(amount) {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  return `${sign}Rp ${Math.round(abs)}`;
}

export function toIsoDate(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatHumanDate(iso) {
  if (!iso) return '';
  const today = toIsoDate();
  const yesterday = toIsoDate(Date.now() - 86400000);
  if (iso === today) return 'Hari ini';
  if (iso === yesterday) return 'Kemarin';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Safe arithmetic evaluator for keypad expressions (supports +, -, *, /).
 */
export function evaluateMathExpr(expr) {
  const clean = String(expr || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[^0-9+\-*/.]/g, '');

  if (!clean) return 0;
  const tokens = clean.match(/(\d+(?:\.\d+)?|[+\-*/])/g);
  if (!tokens || tokens.length === 0) return 0;

  // First pass: * and /
  const stack = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === '*' || tok === '/') {
      const prev = parseFloat(stack.pop() ?? '0');
      const next = parseFloat(tokens[i + 1] ?? '0');
      if (!Number.isFinite(next)) break;
      const res = tok === '*' ? prev * next : next === 0 ? prev : prev / next;
      stack.push(res);
      i += 2;
    } else {
      stack.push(tok);
      i += 1;
    }
  }

  // Second pass: + and -
  let total = parseFloat(stack[0] ?? '0');
  if (!Number.isFinite(total)) total = 0;
  for (let j = 1; j < stack.length; j += 2) {
    const op = stack[j];
    const val = parseFloat(stack[j + 1] ?? '0');
    if (!Number.isFinite(val)) continue;
    if (op === '+') total += val;
    if (op === '-') total -= val;
  }
  return Math.max(0, Math.round(total));
}
