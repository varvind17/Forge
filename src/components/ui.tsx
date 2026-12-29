import React, { useEffect, useState } from 'react';
import { getDB } from '../lib/store';

export const C = { lime: '#C6F36B', limeT: '#2C3519', orange: '#FF8A4C', orangeT: '#3A2418', blue: '#79A6FF', blueT: '#1C2840', amber: '#F2C14E', amberT: '#33290F', pink: '#FF8FB1', pinkT: '#3A1E29', green: '#7FD6A8', greenT: '#1C3027', violet: '#B9A2FF', violetT: '#2A2340', red: '#FF8A80' };

export function Rings({ size, rings, label }: { size: number; rings: { r: number; w: number; color: string; track: string; v: number }[]; label?: string }) {
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: 'none' }}>
      {rings.map((g, i) => {
        const circ = 2 * Math.PI * g.r;
        return (
          <g key={i}>
            <circle cx={c} cy={c} r={g.r} fill="none" stroke={g.track} strokeWidth={g.w} />
            {g.v > 0 && <circle cx={c} cy={c} r={g.r} fill="none" stroke={g.color} strokeWidth={g.w} strokeLinecap="round" strokeDasharray={`${circ * Math.min(1, g.v)} ${circ}`} transform={`rotate(-90 ${c} ${c})`} />}
          </g>
        );
      })}
    </svg>
  );
}
// Session (lime on lift days, orange on cardio days), Mobility (violet, optional) and Diet (blue).
export function ActivityRings({ size, session, mobility, diet, cardioDay, label }: { size: number; session: number; mobility: number; diet: number; cardioDay?: boolean; label?: string }) {
  const w = size * 0.1, gap = w * 1.25;
  const r1 = size / 2 - w / 2 - 1;
  return <Rings size={size} label={label} rings={[
    { r: r1, w, color: cardioDay ? C.orange : C.lime, track: cardioDay ? C.orangeT : C.limeT, v: session },
    { r: r1 - gap, w, color: C.violet, track: C.violetT, v: mobility },
    { r: r1 - gap * 2, w, color: C.blue, track: C.blueT, v: diet },
  ]} />;
}

export const Icon = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  train: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />,
  yoga: <><circle cx="12" cy="4.5" r="2" /><path d="M4 10.5c3 1 5.5 1.5 8 1.5s5-.5 8-1.5M12 12v4l-4.5 5M12 16l4.5 5" /></>,
  eat: <path d="M7 3v7a2 2 0 0 0 2 2v9M11 3v7a2 2 0 0 1-2 2M17 21V3c-2 1.5-3 4-3 7 0 2 1 3 3 3" />,
  body: <path d="M4 20V11M10 20V5M16 20v-6M21 20H3" />,
  back: <path d="M15 5l-7 7 7 7" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  play: <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" />,
  pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  trophy: <path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />,
  swap: <path d="M4 8h14l-4-4M20 16H6l4 4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  clock: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9 2h6" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  barcode: <path d="M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M13 8v8M16 8v8" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  star: <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />,
  sync: <path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" />,
  cloud: <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" />,
};
export function I({ d, size = 20, color = 'currentColor', w = 2, fill = 'none' }: { d: React.ReactNode; size?: number; color?: string; w?: number; fill?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={fill === 'none' ? color : 'none'} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>{d}</svg>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={on} className={'toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)}><span /></button>;
}
export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label?: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function Chips<T extends string>({ value, options, onChange, multi }: { value: T | T[]; options: [T, string][]; onChange: (v: any) => void; multi?: boolean }) {
  const sel = (v: T) => (multi ? (value as T[]).includes(v) : value === v);
  return <div className="chips">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={sel(v)} className={'chip' + (sel(v) ? (multi ? ' lime' : ' on') : '')}
    onClick={() => onChange(multi ? (sel(v) ? (value as T[]).filter((x) => x !== v) : [...(value as T[]), v]) : v)}>{multi && sel(v) ? '✓ ' : ''}{l}</button>)}</div>;
}
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, fmt = (v: number) => String(v), label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; fmt?: (v: number) => string; label: string }) {
  return <div className="row" style={{ gap: 6 }}>
    <button type="button" className="iconbtn" style={{ width: 36, height: 36 }} aria-label={'Less ' + label} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>−</button>
    <span className="num b" style={{ minWidth: 48, textAlign: 'center' }}>{fmt(value)}</span>
    <button type="button" className="iconbtn" style={{ width: 36, height: 36 }} aria-label={'More ' + label} onClick={() => onChange(Math.min(max, +(value + step).toFixed(2)))}>+</button>
  </div>;
}
export function Bar({ v, color, track = '#26292F', h = 8 }: { v: number; color: string; track?: string; h?: number }) {
  return <div className="bar" style={{ background: track, height: h }}><div style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color }} /></div>;
}
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  return <div className="sheet-bg" onClick={onClose}><div className="sheet fadein" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}><div className="grab" />{children}</div></div>;
}
export function Back({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return <button type="button" className="back" onClick={onClick}>‹ {label}</button>;
}
export function ListRow({ title, sub, value, onClick, right }: { title: React.ReactNode; sub?: React.ReactNode; value?: React.ReactNode; onClick?: () => void; right?: React.ReactNode }) {
  const inner = <><div className="grow"><div>{title}</div>{sub && <div className="xs muted" style={{ marginTop: 2 }}>{sub}</div>}</div>{value !== undefined && <span className="small muted" style={{ textAlign: 'right' }}>{value}</span>}{right}{onClick && !right && <span className="chev">›</span>}</>;
  return onClick ? <button type="button" className="listrow" onClick={onClick}>{inner}</button> : <div className="listrow">{inner}</div>;
}

let toastSet: ((s: string | null) => void) | null = null;
export function toast(msg: string) { toastSet?.(msg); setTimeout(() => toastSet?.(null), 2600); }
export function ToastHost() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => { toastSet = setM; return () => { toastSet = null; }; }, []);
  return m ? <div className="toast" role="status">{m}</div> : null;
}

// Units: data is stored in lb.
export const isKg = () => getDB().settings.units === 'kg';
export const wDisp = (lb: number | null | undefined, unit = true) => {
  if (lb === null || lb === undefined) return '—';
  const v = isKg() ? lb / 2.20462 : lb;
  const s = (Math.round(v * 10) / 10).toString();
  return unit ? `${s} ${isKg() ? 'kg' : 'lb'}` : s;
};
export const wIn = (v: number) => (isKg() ? v * 2.20462 : v);
export const unitW = () => (isKg() ? 'kg' : 'lb');
export const fmtMin = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtDate = (d: string, opt: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, opt);

// Two-tap confirm (dialogs like confirm() are blocked in some frames).
export function ConfirmButton({ label, confirmLabel = 'Tap again to confirm', onConfirm, className = 'btn danger' }: { label: string; confirmLabel?: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button type="button" className={className} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>{armed ? confirmLabel : label}</button>;
}

export const isPreview = (() => { try { return window.top !== window; } catch { return true; } })();
export const PreviewNote = () => isPreview ? <div className="warnbox">This is the preview inside Claude. Claude AI, Dropbox sync, barcode scanning and online food search need the installed app, because the preview blocks outside connections. Data here stays in this browser only.</div> : null;
