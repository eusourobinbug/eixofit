import { config } from '../config.js';

/** Remove acentos e coloca em minúsculas, para pesquisa. */
export function searchKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export function clean(value, max = 2000) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\r\n/g, '\n').trim().slice(0, max);
}

export function nullable(value, max) {
  const v = clean(value, max);
  return v === '' ? null : v;
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || ''));
}

/** Aceita apenas links http(s) — evita javascript: e similares. */
export function normalizeUrl(value) {
  const v = clean(value, 500);
  if (!v) return { ok: true, value: null };
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false };
    if (!u.hostname.includes('.')) return { ok: false };
    return { ok: true, value: u.toString() };
  } catch {
    return { ok: false };
  }
}

export function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Data de hoje (YYYY-MM-DD) no fuso configurado. */
export function todayIso(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDate(iso) {
  if (!iso || !isIsoDate(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateTime(date = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: config.timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date).replace(',', ' às');
}

export function daysBetween(fromIso, toIso) {
  return Math.round((new Date(`${toIso}T00:00:00Z`) - new Date(`${fromIso}T00:00:00Z`)) / 86400000);
}

export function reviewState(reviewDate) {
  if (!reviewDate) return null;
  const diff = daysBetween(todayIso(), reviewDate);
  if (diff < 0) return { kind: 'vencida', label: `Revisão vencida há ${-diff} dia${diff === -1 ? '' : 's'}`, diff };
  if (diff === 0) return { kind: 'proxima', label: 'Revisão hoje', diff };
  if (diff <= config.reviewSoonDays) return { kind: 'proxima', label: `Revisão em ${diff} dia${diff === 1 ? '' : 's'}`, diff };
  return { kind: 'ok', label: `Revisão em ${formatDate(reviewDate)}`, diff };
}

export const LEVELS = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export const MUSCLE_GROUPS = [
  'Peito',
  'Costas',
  'Ombros',
  'Bíceps',
  'Tríceps',
  'Antebraço',
  'Abdômen e core',
  'Quadríceps',
  'Posterior de coxa',
  'Glúteos',
  'Panturrilha',
  'Corpo inteiro',
  'Cardio',
  'Mobilidade e alongamento',
];

const TITLES = /^(prof|profa|profª|professor|professora|dr|dra|sr|sra)\.?$/i;

function nameWords(name) {
  // Ignora palavras sem letras iniciais, como "(fictício)", e títulos como "Prof."
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w) && !TITLES.test(w));
}

export function initials(name) {
  const parts = nameWords(name);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export function firstName(name) {
  return nameWords(name)[0] || String(name || '').trim().split(/\s+/)[0] || '';
}

/** Padrão para LIKE com os curingas do usuário escapados (use com ESCAPE '\'). */
export function likePattern(value) {
  return `%${searchKey(value).replace(/[\\%_]/g, (m) => '\\' + m)}%`;
}
