// Who may open the app.
// ALLOWED: SHA-256 hashes of allowed Google emails, injected at build time by the GitHub workflow
// from the repository variable ALLOWED_EMAILS. The emails themselves never appear in code or in the site.
// If no list is set, any Google account may sign in – but each account only ever sees its OWN Drive data.

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function allowedHashes() {
  return String(import.meta.env?.VITE_ALLOWED_EMAIL_HASHES || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export async function emailAllowed(email) {
  const list = allowedHashes();
  if (!list.length) return true;
  return list.includes(await sha256(String(email || '').trim().toLowerCase()));
}

// Optional offline PIN (kept only on this device, as a salted hash)
const PIN_KEY = 'sb.pin';
export const hasPin = () => !!localStorage.getItem(PIN_KEY);
export async function setPin(pin) {
  if (!pin) { localStorage.removeItem(PIN_KEY); return; }
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('');
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await sha256(salt + ':' + pin) }));
}
export async function checkPin(pin) {
  try {
    const { salt, hash } = JSON.parse(localStorage.getItem(PIN_KEY));
    return (await sha256(salt + ':' + pin)) === hash;
  } catch { return false; }
}

// "Unlocked" lasts for this browser tab session only
const UNLOCK_KEY = 'sb.unlocked';
export const isUnlocked = () => sessionStorage.getItem(UNLOCK_KEY) === '1';
export const markUnlocked = () => sessionStorage.setItem(UNLOCK_KEY, '1');
export const lockNow = () => sessionStorage.removeItem(UNLOCK_KEY);
