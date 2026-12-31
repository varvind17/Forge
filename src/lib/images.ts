// Thumbnails for exercises, stretches and gym equipment.
// Built-in: start/end photos from free-exercise-db (public domain), loaded from GitHub and cached offline.
// Yours: a picture you pick, paste or screenshot. It's shrunk to a small JPEG, kept in IndexedDB on this device,
// and synced as its own file in Dropbox (/images), so forge-data.json stays small.
import { useEffect, useState } from 'react';
import { getDB, put, remove, list } from './store';
import { exById, Ex, allExercises } from './exercises';
import { patternOf } from './similar';
export const kindOf = (e: Ex) => (e.c === 'stretching' || e.c === 'yoga' ? 'stretch' : 'exercise') as 'stretch' | 'exercise';

const SRC = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
export const exKey = (exId: string) => 'ex:' + exId;
export const eqKey = (name: string) => 'eq:' + name;
const recId = (key: string) => 'img_' + key.replace(/[^a-z0-9]+/gi, '_').toLowerCase().slice(0, 80);

export function builtinUrls(exId: string): string[] {
  const e = exById(exId);
  if (!e) return [];
  const src = e.img ? e : lookalike(e);
  if (!src || !src.img) return [];
  return Array.from({ length: Math.min(2, src.img) }, (_, i) => `${SRC}${encodeURIComponent(src.id)}/${i}.jpg`);
}

// Exercises without their own photo (ones written for Forge, or added from GRAVL) borrow the photo of the
// closest built-in exercise: same movement pattern, then same main muscle and equipment, then shared words.
const lookCache = new Map<string, Ex | null>();
const words = (n: string) => new Set(n.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['with', 'the', 'and'].includes(w)));
function lookalike(e: Ex): Ex | null {
  if (lookCache.has(e.id)) return lookCache.get(e.id)!;
  let best: Ex | null = null;
  if (e.c !== 'stretching' && e.c !== 'yoga') {
    const pat = patternOf(e), wd = words(e.n);
    let bs = 0;
    for (const x of allExercises()) {
      if (!x.img || x.id === e.id || x.custom) continue;
      const shared = [...words(x.n)].filter((w) => wd.has(w)).length;
      const samePat = pat !== 'other' && patternOf(x) === pat;
      if (!samePat && shared < 2) continue;
      const sc = (samePat ? 4 : 0) + (x.p[0] === e.p[0] ? 2 : 0) + (x.eq === e.eq ? 1.5 : 0) + shared * 1.2 - x.lv * 0.2;
      if (sc > bs) { bs = sc; best = x; }
    }
    if (bs < 5) best = null;
  }
  lookCache.set(e.id, best);
  return best;
}

// ---------- IndexedDB ----------
let dbp: Promise<IDBDatabase> | null = null;
function idb(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('forge-images', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('img');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function idbGet(file: string): Promise<Blob | undefined> {
  const d = await idb();
  return new Promise((res, rej) => { const q = d.transaction('img').objectStore('img').get(file); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
async function idbPut(file: string, b: Blob) {
  const d = await idb();
  return new Promise<void>((res, rej) => { const t = d.transaction('img', 'readwrite'); t.objectStore('img').put(b, file); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}

// ---------- in-memory URLs + change notifications ----------
const urls = new Map<string, string>();
const missing = new Set<string>();
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());
async function urlFor(file: string): Promise<string | null> {
  if (urls.has(file)) return urls.get(file)!;
  try {
    const b = await idbGet(file);
    if (!b) { missing.add(file); return null; }
    const u = URL.createObjectURL(b); urls.set(file, u); missing.delete(file); return u;
  } catch { return null; }
}
export const userImage = (key: string) => { const r = getDB().images?.[recId(key)]; return r && !r.del ? r : null; };

// The picture to show for a key: yours first, then the built-in photo, else null.
export function useImage(key: string, builtin?: string | null): { url: string | null; mine: boolean } {
  const rec = userImage(key);
  const [n, bump] = useState(0);
  useEffect(() => { const f = () => bump((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { if (rec && !urls.has(rec.file)) urlFor(rec.file).then((u) => u && bump((x) => x + 1)); }, [rec?.file, n]);
  if (rec && urls.has(rec.file)) return { url: urls.get(rec.file)!, mine: true };
  return { url: builtin || null, mine: false };
}

// ---------- adding and removing ----------
async function shrink(b: Blob, max = 360): Promise<Blob> {
  const url = URL.createObjectURL(b);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file isn't a picture Forge can read")); i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((o) => (o ? res(o) : rej(new Error('Could not save the picture'))), 'image/jpeg', 0.8));
  } finally { URL.revokeObjectURL(url); }
}
const PKEY = 'forge.imgPending';
const pending = (): string[] => { try { return JSON.parse(localStorage.getItem(PKEY) || '[]'); } catch { return []; } };
const setPending = (p: string[]) => { try { localStorage.setItem(PKEY, JSON.stringify(Array.from(new Set(p)))); } catch {} };

export async function setImage(key: string, src: Blob) {
  const small = await shrink(src);
  const file = `${recId(key).slice(4)}-${Date.now().toString(36)}.jpg`;
  await idbPut(file, small);
  urls.set(file, URL.createObjectURL(small));
  setPending([...pending(), file]);
  put('images', { id: recId(key), u: 0, key, file });
  notify();
}
export function clearImage(key: string) { const r = userImage(key); if (r) remove('images', r.id); notify(); }

// Paste from the clipboard (iOS shows a small "Paste" bubble to allow it).
export async function pasteImage(): Promise<Blob> {
  const cb: any = navigator.clipboard;
  if (!cb?.read) throw new Error("This browser can't paste pictures. Save the screenshot to Photos and use Choose photo.");
  const items = await cb.read();
  for (const it of items) { const t = it.types.find((x: string) => x.startsWith('image/')); if (t) return it.getType(t); }
  throw new Error('No picture on the clipboard. Copy an image first, or use Choose photo.');
}
export function searchUrl(name: string, kind: 'exercise' | 'stretch' | 'equipment') {
  const q = `${name} ${kind === 'stretch' ? 'stretch pose' : kind === 'equipment' ? 'gym machine' : 'exercise'}`;
  return 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q);
}

// ---------- Dropbox ----------
// Called from the Dropbox sync: uploads pictures added on this device, downloads ones added elsewhere.
export async function syncImages(io: { up: (path: string, b: Blob) => Promise<void>; down: (path: string) => Promise<Blob | null> }) {
  const left: string[] = [];
  for (const file of pending()) {
    try { const b = await idbGet(file); if (b) await io.up('/images/' + file, b); } catch { left.push(file); }
  }
  setPending(left);
  let got = false;
  for (const r of list('images')) {
    if (urls.has(r.file)) continue;
    try {
      if (await idbGet(r.file)) continue;
      const b = await io.down('/images/' + r.file);
      if (b) { await idbPut(r.file, b); missing.delete(r.file); got = true; }
    } catch {}
  }
  if (got) notify();
}
