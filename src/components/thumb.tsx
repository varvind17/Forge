import React, { useRef, useState } from 'react';
import { useImage, setImage, clearImage, pasteImage, searchUrl, userImage } from '../lib/images';
import { Sheet, toast, C, I, Icon } from './ui';

type Kind = 'exercise' | 'stretch' | 'equipment';
const ph: Record<Kind, React.ReactNode> = { exercise: Icon.train, stretch: Icon.yoga, equipment: Icon.gear };

// Small square picture. Shows your picture, else the built-in photo, else a placeholder.
export function Thumb({ k, builtin, size = 48, kind = 'exercise', onClick, label }: { k: string; builtin?: string | null; size?: number; kind?: Kind; onClick?: () => void; label?: string }) {
  const { url } = useImage(k, builtin);
  const [bad, setBad] = useState(false);
  const show = url && !bad;
  const style: React.CSSProperties = { width: size, height: size, borderRadius: Math.round(size / 4.5), flex: 'none', overflow: 'hidden', background: show ? '#fff' : 'var(--card2)', border: '1px solid var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };
  const inner = show ? <img src={url!} alt="" loading="lazy" onError={() => setBad(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <I d={ph[kind]} size={Math.round(size * 0.42)} color="#6B717C" />;
  return onClick ? <button type="button" style={style} aria-label={label || 'Picture'} onClick={(e) => { e.stopPropagation(); onClick(); }}>{inner}</button> : <span style={style} aria-hidden="true">{inner}</span>;
}

// Large picture (e.g. the yoga player or exercise details). Built-in exercises show start and end positions.
export function BigPicture({ k, builtins = [], height = 180, onEdit }: { k: string; builtins?: string[]; height?: number; onEdit?: () => void }) {
  const { url, mine } = useImage(k, builtins[0]);
  const list = mine ? [url!] : builtins;
  if (!list.length || !url) return null;
  return (
    <button type="button" onClick={onEdit} aria-label="Change picture" style={{ display: 'grid', gridTemplateColumns: `repeat(${list.length}, 1fr)`, gap: 6, padding: 0, border: 0, background: 'none', width: '100%' }}>
      {list.map((u) => <img key={u} src={u} alt="" style={{ width: '100%', height, objectFit: 'contain', background: '#0F1013', borderRadius: 16 }} />)}
    </button>
  );
}

// Add or change a picture: search Google Images, then paste or choose the screenshot.
export function ImageSheet({ open, onClose, k, name, kind = 'exercise', builtins = [] }: { open: boolean; onClose: () => void; k: string; name: string; kind?: Kind; builtins?: string[] }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const mine = !!userImage(k);
  const use = async (get: () => Promise<Blob>) => {
    setBusy(true);
    try { await setImage(k, await get()); toast('Picture saved'); onClose(); } catch (e: any) { toast(e.message || 'Could not add that picture'); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} label="Picture">
      <div className="b">Picture · {name}</div>
      <BigPicture k={k} builtins={builtins} height={150} />
      <a className="btn white" style={{ textDecoration: 'none' }} href={searchUrl(name, kind)} target="_blank" rel="noopener noreferrer"><I d={Icon.search} size={16} />Find image on Google</a>
      <div className="xs muted" style={{ lineHeight: 1.45, marginTop: -4 }}>Pick one you like, then either long-press it and tap Copy, or take a screenshot. Come back here and paste it or choose it from Photos.</div>
      <div className="grid2">
        <button type="button" className="btn" disabled={busy} onClick={() => use(pasteImage)}>Paste</button>
        <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}><I d={Icon.camera} size={16} />Choose photo</button>
      </div>
      <input ref={file} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) use(async () => f); }} />
      {mine && <button type="button" className="btn danger" onClick={() => { clearImage(k); toast(builtins.length ? 'Back to the built-in photo' : 'Picture removed'); onClose(); }}>{builtins.length ? 'Use the built-in photo instead' : 'Remove picture'}</button>}
      <div className="xs dim" style={{ lineHeight: 1.45 }}>Screenshots are cropped to a small thumbnail and synced to your Dropbox. Pictures are for your own use; built-in photos come from the public-domain free-exercise-db.</div>
      {busy && <div className="xs" style={{ color: C.lime }}>Saving…</div>}
    </Sheet>
  );
}
