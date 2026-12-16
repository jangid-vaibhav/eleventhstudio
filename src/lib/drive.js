// Google sign-in (Google Identity Services) + Google Drive REST calls.
// Scope is drive.file only: the app can see ONLY files it created itself, nothing else in your Drive.

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
export const ROOT_FOLDER = 'Bahi';
// Earlier names of the folder: an existing one is renamed and kept, so no data is left behind
const OLD_ROOT_FOLDERS = ['Folio', '11 Studio Billing'];
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const TOKEN_KEY = 'sb.gtoken';
const HINT_KEY = 'sb.gemail';
const FOLDERS_KEY = 'sb.gfolders';

export class AuthError extends Error {}

/** Client ID: set at build time (VITE_GOOGLE_CLIENT_ID) or typed in Settings (kept in this browser). */
export function getClientId() {
  return localStorage.getItem('sb.clientId') || import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
}
export function setClientId(id) {
  if (id) localStorage.setItem('sb.clientId', id.trim());
  else localStorage.removeItem('sb.clientId');
}

let gisPromise;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisPromise = null; reject(new Error('Could not load Google sign-in. Are you online?')); };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

function savedToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (t && t.expiresAt > Date.now() + 60000) return t;
  } catch { /* ignore */ }
  return null;
}

export function hasToken() {
  return !!savedToken();
}

export function signedInEmail() {
  return localStorage.getItem(HINT_KEY) || '';
}

/**
 * Ask Google for an access token. interactive=true shows the Google account popup
 * (must be called from a button click). interactive=false tries silently.
 */
export async function signIn({ interactive = true } = {}) {
  const clientId = getClientId();
  if (!clientId) throw new Error('Google Client ID is not set. Add it in Settings → Google Drive.');
  await loadGis();
  const token = await new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      login_hint: signedInEmail() || undefined,
      callback: (resp) => {
        if (resp.error) reject(new AuthError(resp.error_description || resp.error));
        else resolve(resp);
      },
      error_callback: (err) => reject(new AuthError(err?.message || err?.type || 'Sign-in was cancelled')),
    });
    client.requestAccessToken({ prompt: interactive ? (signedInEmail() ? '' : 'consent') : 'none' });
  });
  if (!window.google.accounts.oauth2.hasGrantedAllScopes(token, SCOPE)) {
    throw new AuthError('Please allow access to Google Drive files created by this app.');
  }
  const t = { accessToken: token.access_token, expiresAt: Date.now() + (Number(token.expires_in) || 3600) * 1000 };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  try {
    const about = await api('/about?fields=user(emailAddress,displayName)');
    if (about?.user?.emailAddress) localStorage.setItem(HINT_KEY, about.user.emailAddress);
  } catch { /* not important */ }
  return t;
}

export function signOut() {
  const t = savedToken();
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(HINT_KEY);
  localStorage.removeItem(FOLDERS_KEY);
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.accessToken, () => {});
}

async function api(path, { method = 'GET', headers = {}, body, raw = false, base = API } = {}) {
  const t = savedToken();
  if (!t) throw new AuthError('Not signed in to Google');
  const res = await fetch(base + path, { method, headers: { Authorization: `Bearer ${t.accessToken}`, ...headers }, body });
  if (res.status === 401) {
    sessionStorage.removeItem(TOKEN_KEY);
    throw new AuthError('Google sign-in expired');
  }
  if (!res.ok) {
    let msg = `${res.status}`;
    try { msg = (await res.json())?.error?.message || msg; } catch { /* ignore */ }
    throw new Error(`Google Drive: ${msg}`);
  }
  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export async function findFile(name, parentId, mimeType) {
  const parts = [`name='${q(name)}'`, 'trashed=false'];
  if (parentId) parts.push(`'${parentId}' in parents`);
  if (mimeType) parts.push(`mimeType='${mimeType}'`);
  const r = await api(`/files?q=${encodeURIComponent(parts.join(' and '))}&fields=files(id,name,version,modifiedTime)&spaces=drive&pageSize=10`);
  return r.files?.[0] || null;
}

async function createFolder(name, parentId) {
  return api('/files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined }),
  });
}

/** Folder id for a path like ["Invoices", "2025", "11-Nov"] inside the app folder. Cached per browser. */
export async function folderFor(path = []) {
  const cache = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '{}');
  const full = [ROOT_FOLDER, ...path];
  let parent = null;
  for (let i = 0; i < full.length; i++) {
    const key = full.slice(0, i + 1).join('/');
    if (cache[key]) { parent = cache[key]; continue; }
    let found = await findFile(full[i], parent, FOLDER_MIME);
    if (!found && i === 0) {
      for (const old of OLD_ROOT_FOLDERS) {
        found = await findFile(old, null, FOLDER_MIME);
        if (found) {
          await api(`/files/${found.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: ROOT_FOLDER }) });
          break;
        }
      }
    }
    parent = found ? found.id : (await createFolder(full[i], parent)).id;
    cache[key] = parent;
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(cache));
  }
  return parent;
}

export function forgetFolders() {
  localStorage.removeItem(FOLDERS_KEY);
}

export async function getMeta(fileId) {
  return api(`/files/${fileId}?fields=id,name,version,modifiedTime,trashed`);
}

export async function downloadJson(fileId) {
  const res = await api(`/files/${fileId}?alt=media`, { raw: true });
  return res.json();
}

export async function downloadBlob(fileId) {
  const res = await api(`/files/${fileId}?alt=media`, { raw: true });
  return res.blob();
}

/** Create a new file (any type) in a folder. Returns {id, version, webViewLink}. */
export async function createFile(name, parentId, blob, mimeType) {
  const boundary = 'sb' + Math.random().toString(36).slice(2);
  const meta = { name, parents: [parentId], mimeType };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`,
  ]);
  return api('/files?uploadType=multipart&fields=id,version,webViewLink', {
    base: UPLOAD,
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
}

/** Replace a file's content. Returns {id, version}. */
export async function updateFile(fileId, blob, mimeType, newName) {
  if (newName) {
    await api(`/files/${fileId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newName }) });
  }
  return api(`/files/${fileId}?uploadType=media&fields=id,version,webViewLink`, {
    base: UPLOAD,
    method: 'PATCH',
    headers: { 'Content-Type': mimeType },
    body: blob,
  });
}

export const driveViewUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
export const driveFolderUrl = (id) => `https://drive.google.com/drive/folders/${id}`;
