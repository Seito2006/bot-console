import { verifyEd25519 } from './ed25519.js';

const VERIFY_KEYS = {
  k1: 'MCowBQYDK2VwAyEAxvBccLYD9Ssybk5Gi85dHDd4QOoJCzFwA0aVsdIMGs8',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const verifierCache = new Map();
const encoder = new TextEncoder();
const active = new Map();

function decodeBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const SPKI_PREFIX = [0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];

function rawPublicKey(kid) {
  const spki = decodeBase64Url(VERIFY_KEYS[kid]);
  if (!spki || spki.length !== 44 || SPKI_PREFIX.some((b, i) => spki[i] !== b)) return null;
  return spki.slice(12);
}

async function subtleKey(kid) {
  const encoded = VERIFY_KEYS[kid];
  if (!encoded || !globalThis.crypto?.subtle) return null;
  if (!verifierCache.has(kid)) {
    const bytes = decodeBase64Url(encoded);
    verifierCache.set(kid, bytes
      ? crypto.subtle.importKey('spki', bytes, { name: 'Ed25519' }, false, ['verify']).catch(() => null)
      : Promise.resolve(null));
  }
  try { return await verifierCache.get(kid); } catch { return null; }
}

async function signatureValid(kid, message, signature) {
  const key = await subtleKey(kid);
  if (key) {
    try { return await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, message); } catch {   }
  }
  const raw = rawPublicKey(kid);
  return !!raw && verifyEd25519(raw, signature, message);
}

let lastReason = '';
export const licenseReason = () => lastReason;

export async function checkKey(raw, { savedActivation = null } = {}) {
  const value = String(raw ?? '').replace(/\s+/g, '');
  if (!value) return { key: '', reason: 'empty' };
  if (value.length > 1024) return { key: '', reason: 'format' };
  const [prefix, encodedPayload, encodedSignature, extra] = value.split('.');
  if (prefix !== 'BC1' || !encodedPayload || !encodedSignature || extra !== undefined) return { key: '', reason: 'format' };

  try {
    const payloadBytes = decodeBase64Url(encodedPayload);
    const signature = decodeBase64Url(encodedSignature);
    if (!payloadBytes || !signature || signature.length !== 64) return { key: '', reason: 'format' };

    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));
    if (!payload || payload.v !== 1 || payload.p !== 'bot-console' || !UUID.test(payload.id)) return { key: '', reason: 'format' };
    const pack = payload.pack === undefined ? 'hi3' : payload.pack;
    if (!['hi3', 'hsr', 'both', 'hsr-kafka'].includes(pack)) return { key: '', reason: 'format' };
    if (!Number.isSafeInteger(payload.iat) || (payload.exp !== null && !Number.isSafeInteger(payload.exp))) return { key: '', reason: 'format' };
    const redeem = payload.mode === 'redeem';
    if (payload.mode !== undefined && (!redeem || !Number.isSafeInteger(payload.exp))) return { key: '', reason: 'format' };

    const now = Math.floor(Date.now() / 1000);
    if (payload.iat > now + 300) return { key: '', reason: 'clock' };
    const recorded = savedActivation?.at;
    const redeemed = redeem && savedActivation?.key === value && Number.isSafeInteger(recorded) &&
      recorded >= payload.iat - 300 && recorded < payload.exp && recorded <= now + 300;
    if (payload.exp !== null && (payload.exp <= payload.iat || (payload.exp <= now && !redeemed))) return { key: '', reason: 'expired' };

    const message = encoder.encode(`${prefix}.${encodedPayload}`);
    if (!await signatureValid(payload.kid, message, signature)) return { key: '', reason: 'signature' };
    return { key: value, pack, reason: '', activation: redeem ? { key: value, at: redeemed ? recorded : now } : null };
  } catch {
    return { key: '', reason: 'format' };
  }
}

export async function parseKey(raw) {
  return (await checkKey(raw)).key || null;
}

export const premium = () => active.size > 0;
export const themeEntitled = pack => active.has(pack);
export const licenseRecords = () => [...new Set(active.values())].map(({ key, activation }) => ({ key, activation }));

export async function setLicense(raw, { preserveActive = false, savedActivation = null, onlyMissing = false } = {}) {
  const r = await checkKey(raw, { savedActivation });
  if (!preserveActive) active.clear();
  lastReason = r.reason;
  if (!r.key) return false;
  const packs = r.pack === 'both' ? ['hi3', 'hsr'] : [r.pack];
  const writable = packs.filter(pack => !onlyMissing || !active.has(pack));
  for (const pack of writable) active.set(pack, r);
  return writable.length > 0;
}

export function clearLicense() {
  active.clear();
  lastReason = '';
}

