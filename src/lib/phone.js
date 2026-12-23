/**
 * Telefones são guardados apenas com dígitos, já com o código do país
 * (formato usado pelo WhatsApp: 5511987654321).
 *
 * - "+55 (11) 98765-4321" → "5511987654321"
 * - "(11) 98765-4321"     → "5511987654321" (sem código do país: assume Brasil)
 * - "+1 415 555 1234"     → "14155551234"   (com + ou 00, o código é respeitado)
 */
export function normalizePhone(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  const hasCountryPrefix = raw.startsWith('+') || raw.startsWith('00');
  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('00')) digits = digits.slice(2);
  if (!hasCountryPrefix) {
    digits = digits.replace(/^0+/, ''); // remove 0 de operadora/DDD
    if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  }
  if (digits.length < 11 || digits.length > 15) return null;
  if (digits.startsWith('55') && !(digits.length === 12 || digits.length === 13)) return null;
  return digits;
}

export function formatPhone(digits) {
  const d = String(digits || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) {
    const ddd = d.slice(2, 4);
    const n = d.slice(4);
    const local = n.length === 9 ? `${n.slice(0, 5)}-${n.slice(5)}` : `${n.slice(0, 4)}-${n.slice(4)}`;
    return `+55 (${ddd}) ${local}`;
  }
  return `+${d}`;
}

/** Link "click to chat" oficial do WhatsApp, com o texto codificado. */
export function whatsappUrl(digits, text) {
  const d = String(digits || '').replace(/\D/g, '');
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
