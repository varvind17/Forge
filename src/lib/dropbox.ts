import { importHealth, hashText, ImportSummary } from './health';
// Dropbox sync: PKCE sign-in (no secret), then one JSON file in the app's Dropbox folder.
// Each device downloads, merges record by record (newest wins), and uploads the merged copy.
import { syncImages } from './images';
import { getSecrets, setSecrets, getDB, mergeDB, replaceDB, exportJSON, today } from './store';

const FILE = '/forge-data.json';
const redirectUri = () => location.origin + location.pathname;

function b64url(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function connectDropbox(appKey: string) {
  const arr = new Uint8Array(48); crypto.getRandomValues(arr);
  const verifier = b64url(arr.buffer);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  setSecrets({ dbxAppKey: appKey, dbxVerifier: verifier });
  const u = new URL('https://www.dropbox.com/oauth2/authorize');
  u.search = new URLSearchParams({ client_id: appKey, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: redirectUri() }).toString();
  location.href = u.toString();
}
// Call on startup: finishes the sign-in if Dropbox sent us back with ?code=
export async function finishDropboxRedirect() {
  const q = new URLSearchParams(location.search);
  const code = q.get('code');
  if (!code) return false;
  const s = getSecrets();
  history.replaceState(null, '', redirectUri());
  if (!s.dbxAppKey || !s.dbxVerifier) return false;
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, grant_type: 'authorization_code', client_id: s.dbxAppKey, code_verifier: s.dbxVerifier, redirect_uri: redirectUri() }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error_description || 'Dropbox sign-in failed');
  setSecrets({ dbxRefresh: j.refresh_token, dbxAccess: j.access_token, dbxExp: Date.now() + (j.expires_in - 60) * 1000, dbxVerifier: undefined });
  return true;
}
export const dropboxConnected = () => !!getSecrets().dbxRefresh;
export function disconnectDropbox() { setSecrets({ dbxRefresh: undefined, dbxAccess: undefined, dbxExp: undefined, lastSync: undefined }); }

async function token() {
  const s = getSecrets();
  if (s.dbxAccess && s.dbxExp && s.dbxExp > Date.now()) return s.dbxAccess;
  if (!s.dbxRefresh || !s.dbxAppKey) throw new Error('Dropbox is not connected');
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.dbxRefresh, client_id: s.dbxAppKey }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error_description || 'Dropbox token refresh failed');
  setSecrets({ dbxAccess: j.access_token, dbxExp: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token as string;
}
async function download(path: string) {
  const res = await fetch('https://content.dropboxapi.com/2/files/download', {
    method: 'POST', headers: { Authorization: 'Bearer ' + (await token()), 'Dropbox-API-Arg': JSON.stringify({ path }) },
  });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error('Dropbox download failed (' + res.status + ')');
  return res.text();
}
async function downloadBlob(path: string) {
  const res = await fetch('https://content.dropboxapi.com/2/files/download', {
    method: 'POST', headers: { Authorization: 'Bearer ' + (await token()), 'Dropbox-API-Arg': JSON.stringify({ path }) },
  });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error('Dropbox download failed (' + res.status + ')');
  return res.blob();
}
async function upload(path: string, body: string | Blob) {
  const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': JSON.stringify({ path, mode: 'overwrite', mute: true }) },
    body,
  });
  if (!res.ok) throw new Error('Dropbox upload failed (' + res.status + ')');
}

let syncing: Promise<void> | null = null;
export type SyncState = { busy: boolean; error?: string; at?: number };
let state: SyncState = { busy: false };
const subs = new Set<(s: SyncState) => void>();
export const onSync = (f: (s: SyncState) => void) => { subs.add(f); return () => subs.delete(f); };
const set = (s: SyncState) => { state = s; subs.forEach((f) => f(s)); };
export const syncState = () => state;

export function syncNow(): Promise<void> {
  if (!dropboxConnected()) return Promise.resolve();
  if (syncing) return syncing;
  set({ ...state, busy: true, error: undefined });
  syncing = (async () => {
    try {
      const remoteText = await download(FILE);
      if (remoteText) {
        const remote = JSON.parse(remoteText);
        replaceDB(mergeDB(getDB(), remote), false);
      }
      const body = exportJSON();
      await upload(FILE, body);
      const d = today();
      if (getSecrets().lastBackup !== d) { await upload(`/backups/forge-${d}.json`, body); setSecrets({ lastBackup: d }); }
      setSecrets({ lastSync: Date.now() });
      set({ busy: false, at: Date.now() });
      await pullHealth();
      await syncImages({ up: (p, b) => upload(p, b), down: downloadBlob });
    } catch (e: any) {
      set({ busy: false, error: e.message || String(e), at: state.at });
    } finally { syncing = null; }
  })();
  return syncing;
}

// Apple Health: a Shortcut can save its output as health.txt (or health.json) in this app's Dropbox folder.
// Each sync reads it and imports anything new.
async function pullHealth() {
  try {
    for (const path of ['/health.txt', '/health.json', '/health.csv']) {
      const text = await download(path);
      if (!text || !text.trim()) continue;
      const h = hashText(text);
      if (getSecrets().healthHash === h) return;
      const r = importHealth(text);
      setSecrets({ healthHash: h, healthAt: Date.now() });
      if (r.changed) healthSubs.forEach((f) => f(r));
      return;
    }
  } catch (e) { console.warn('health pull failed', e); }
}
const healthSubs = new Set<(r: ImportSummary) => void>();
export const onHealthImport = (f: (r: ImportSummary) => void) => { healthSubs.add(f); return () => healthSubs.delete(f); };
