// Small SVG charts for the Stats page. Tap or drag across a chart to read exact values.
import React, { useRef, useState } from 'react';

const W = 340;
const GRID = '#262930', AXIS = '#9BA1AB', SURF = '#16181C';
const t = (d: string) => new Date(d + 'T12:00:00').getTime();

function niceTicks(lo: number, hi: number, n = 3) {
  if (hi <= lo) hi = lo + 1;
  const span = hi - lo, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => span / s <= n + 0.5) || 10 * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Pointer handling shared by both charts: finds the nearest x position while the finger moves.
function usePick(count: number, xAt: (i: number) => number) {
  const ref = useRef<SVGSVGElement>(null);
  const [i, setI] = useState<number | null>(null);
  const pick = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || !count) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    for (let k = 0; k < count; k++) { const d = Math.abs(xAt(k) - x); if (d < bd) { bd = d; best = k; } }
    setI(best);
  };
  const handlers = { onPointerDown: pick, onPointerMove: (e: React.PointerEvent) => (e.buttons || e.pointerType === 'mouse') && pick(e), onPointerLeave: () => setI(null) };
  return { ref, i, handlers, clear: () => setI(null) };
}

function Tip({ x, top, lines, chartH }: { x: number; top: number; lines: [string, string, string?][]; chartH: number }) {
  const w = 150, h = 16 + lines.length * 16;
  const left = Math.min(W - w - 2, Math.max(2, x - w / 2));
  const y = Math.max(2, Math.min(chartH - h - 2, top - h - 10));
  return (
    <g pointerEvents="none">
      <rect x={left} y={y} width={w} height={h} rx={8} fill="#24272D" stroke="#3A3E46" />
      {lines.map(([label, value, color], k) => (
        <g key={k}>
          {color && <rect x={left + 9} y={y + 10 + k * 16} width={8} height={8} rx={2} fill={color} />}
          <text x={left + (color ? 22 : 10)} y={y + 18 + k * 16} fontSize="11" fill={k === 0 && !color ? AXIS : '#F3F4F6'}>{label}</text>
          <text x={left + w - 10} y={y + 18 + k * 16} fontSize="11" fill="#F3F4F6" textAnchor="end" fontWeight={600}>{value}</text>
        </g>
      ))}
    </g>
  );
}

export type LineSeries = { name: string; color: string; points: { x: string; y: number }[]; dots?: boolean; dash?: boolean; noLine?: boolean };
type LineProps = { series: LineSeries[]; height?: number; fmt?: (v: number) => string; target?: { y: number; label: string }; label: string; zeroBased?: boolean };
export function LineChart(p: LineProps) {
  return p.series.some((s) => s.points.length) ? <LineInner {...p} /> : <div className="empty">No data in this range yet.</div>;
}
function LineInner({ series, height = 170, fmt = (v) => String(Math.round(v)), target, label, zeroBased = false }: LineProps) {
  const all = series.flatMap((s) => s.points);
  const xs = Array.from(new Set(all.map((p) => p.x))).sort();
  const PL = 38, PR = 10, PT = 12, PB = 22;
  const ys = all.map((p) => p.y).concat(target ? [target.y] : []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (zeroBased) lo = Math.min(0, lo);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
  const ticks = niceTicks(zeroBased ? lo : lo - pad, hi + pad);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const t0 = t(xs[0]), t1 = t(xs[xs.length - 1]);
  const X = (d: string) => (t1 === t0 ? (PL + W - PR) / 2 : PL + ((t(d) - t0) / (t1 - t0)) * (W - PL - PR));
  const Y = (v: number) => PT + ((y1 - v) / (y1 - y0 || 1)) * (height - PT - PB);
  const { ref, i, handlers } = usePick(xs.length, (k) => X(xs[k]));
  const xl = xs.length > 2 ? [xs[0], xs[Math.floor(xs.length / 2)], xs[xs.length - 1]] : xs;
  return (
    <div className="col" style={{ gap: 6 }}>
      <svg ref={ref} width="100%" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label} style={{ touchAction: 'pan-y', display: 'block' }} {...handlers}>
        {ticks.map((v) => <g key={v}><line x1={PL} x2={W - PR} y1={Y(v)} y2={Y(v)} stroke={GRID} /><text x={PL - 6} y={Y(v) + 4} fontSize="10" fill={AXIS} textAnchor="end">{fmt(v)}</text></g>)}
        {target && <g><line x1={PL} x2={W - PR} y1={Y(target.y)} y2={Y(target.y)} stroke="#C9CDD4" strokeDasharray="4 4" strokeWidth={1.25} /><text x={W - PR} y={Y(target.y) - 5} fontSize="10" fill="#C9CDD4" textAnchor="end">{target.label}</text></g>}
        {xl.map((d, k) => <text key={d} x={X(d)} y={height - 6} fontSize="10" fill={AXIS} textAnchor={k === 0 ? 'start' : k === xl.length - 1 ? 'end' : 'middle'}>{shortDate(d)}</text>)}
        {series.map((s) => {
          const pts = s.points.slice().sort((a, b) => (a.x < b.x ? -1 : 1));
          const path = pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
          return <g key={s.name}>
            {pts.length > 1 && !s.noLine && <path d={path} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '5 4' : undefined} />}
            {(s.dots || pts.length < 2) && pts.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r={pts.length > 40 ? 2.2 : 3.5} fill={s.color} stroke={SURF} strokeWidth={pts.length > 40 ? 0 : 2} />)}
          </g>;
        })}
        {i !== null && (() => {
          const d = xs[i];
          const vals = series.map((s) => ({ s, p: s.points.find((p) => p.x === d) })).filter((v) => v.p);
          const top = Math.min(...vals.map((v) => Y(v.p!.y)));
          return <g pointerEvents="none">
            <line x1={X(d)} x2={X(d)} y1={PT} y2={height - PB} stroke="#5A5F68" />
            {vals.map((v) => <circle key={v.s.name} cx={X(d)} cy={Y(v.p!.y)} r={5} fill={v.s.color} stroke={SURF} strokeWidth={2} />)}
            <Tip x={X(d)} top={top} chartH={height} lines={[[shortDate(d), ''], ...vals.map((v) => [v.s.name, fmt(v.p!.y), series.length > 1 ? v.s.color : undefined] as [string, string, string?])]} />
          </g>;
        })()}
      </svg>
      {series.length > 1 && <Legend items={series.map((s) => [s.name, s.color])} />}
    </div>
  );
}

export type Bar = { key: string; label: string; segs: { name: string; v: number; color: string }[]; faded?: boolean };
type BarProps = { bars: Bar[]; height?: number; fmt?: (v: number) => string; target?: { y: number; label: string }; label: string; legend?: boolean; tipTotal?: boolean };
export function BarChart(p: BarProps) {
  return p.bars.length ? <BarInner {...p} /> : <div className="empty">No data in this range yet.</div>;
}
function BarInner({ bars, height = 170, fmt = (v) => String(Math.round(v)), target, label, legend = true, tipTotal = true }: BarProps) {
  const PL = 38, PR = 10, PT = 12, PB = 22;
  const totals = bars.map((b) => b.segs.reduce((a, s) => a + s.v, 0));
  const ticks = niceTicks(0, Math.max(1, ...totals, target ? target.y * 1.05 : 0));
  const y1 = ticks[ticks.length - 1];
  const slot = (W - PL - PR) / bars.length;
  const bw = Math.max(3, Math.min(28, slot - (bars.length > 20 ? 2 : 6)));
  const X = (k: number) => PL + slot * k + slot / 2;
  const Y = (v: number) => PT + ((y1 - v) / y1) * (height - PT - PB);
  const { ref, i, handlers } = usePick(bars.length, X);
  const every = Math.ceil(bars.length / 6);
  const names = Array.from(new Map(bars.flatMap((b) => b.segs.map((s) => [s.name, s.color] as [string, string]))).entries());
  return (
    <div className="col" style={{ gap: 6 }}>
      <svg ref={ref} width="100%" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label} style={{ touchAction: 'pan-y', display: 'block' }} {...handlers}>
        {ticks.map((v) => <g key={v}><line x1={PL} x2={W - PR} y1={Y(v)} y2={Y(v)} stroke={GRID} /><text x={PL - 6} y={Y(v) + 4} fontSize="10" fill={AXIS} textAnchor="end">{fmt(v)}</text></g>)}
        {bars.map((b, k) => {
          let acc = 0;
          const visible = b.segs.filter((s) => s.v > 0);
          return <g key={b.key} opacity={i !== null && i !== k ? 0.45 : b.faded ? 0.4 : 1}>
            {visible.map((s, j) => {
              const yTop = Y(acc + s.v), yBot = Y(acc);
              acc += s.v;
              const h = Math.max(0, yBot - yTop - (j > 0 ? 2 : 0));
              const top = j === visible.length - 1;
              const r = Math.min(4, bw / 2, h);
              const x0 = X(k) - bw / 2;
              const d = top ? `M${x0} ${yTop + h}V${yTop + r}Q${x0} ${yTop} ${x0 + r} ${yTop}H${x0 + bw - r}Q${x0 + bw} ${yTop} ${x0 + bw} ${yTop + r}V${yTop + h}Z` : `M${x0} ${yTop}h${bw}v${h}h${-bw}Z`;
              return <path key={s.name} d={d} fill={s.color} />;
            })}
          </g>;
        })}
        {target && <g pointerEvents="none"><line x1={PL} x2={W - PR} y1={Y(target.y)} y2={Y(target.y)} stroke="#C9CDD4" strokeDasharray="4 4" strokeWidth={1.25} /><text x={W - PR} y={Y(target.y) - 5} fontSize="10" fill="#C9CDD4" textAnchor="end">{target.label}</text></g>}
        {bars.map((b, k) => (k % every === 0 || k === bars.length - 1) && (bars.length - 1 - k >= every || k === bars.length - 1) ? <text key={b.key} x={k === 0 ? Math.max(PL, X(k) - bw / 2) : k === bars.length - 1 ? Math.min(W - PR, X(k) + bw / 2) : X(k)} y={height - 6} fontSize="10" fill={AXIS} textAnchor={k === 0 ? 'start' : k === bars.length - 1 ? 'end' : 'middle'}>{b.label}</text> : null)}
        {i !== null && (() => {
          const b = bars[i];
          const lines: [string, string, string?][] = [[b.label, tipTotal ? fmt(totals[i]) : '']];
          if (b.segs.length > 1) for (const s of b.segs.slice().reverse()) lines.push([s.name, fmt(s.v), s.color]);
          return <Tip x={X(i)} top={Y(totals[i])} chartH={height} lines={lines} />;
        })()}
      </svg>
      {legend && names.length > 1 && <Legend items={names} />}
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return <div className="row xs muted" style={{ gap: 14, flexWrap: 'wrap' }}>{items.map(([n, c]) => <span key={n} className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: c }} />{n}</span>)}</div>;
}

export function Sparkline({ values, color, width = 90, height = 28, label }: { values: number[]; color: string; width?: number; height?: number; label: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const X = (k: number) => 2 + (k / (values.length - 1)) * (width - 4);
  const Y = (v: number) => 3 + ((hi - v) / (hi - lo || 1)) * (height - 6);
  const d = values.map((v, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}><path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /><circle cx={X(values.length - 1)} cy={Y(values[values.length - 1])} r={3} fill={color} /></svg>;
}

// Horizontal bars with a target tick, e.g. weekly sets per muscle.
export function HBars({ rows, fmt = (v) => String(Math.round(v)) }: { rows: { name: string; v: number; target?: number; color: string; note?: string }[]; fmt?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.v, r.target || 0)));
  return (
    <div className="col" style={{ gap: 0 }}>
      {rows.map((r) => (
        <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '96px minmax(0,1fr) 54px', gap: 10, alignItems: 'center', height: 32 }}>
          <span className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}{r.note && <span style={{ color: 'var(--lime)', fontSize: 10, fontWeight: 700 }}> {r.note}</span>}</span>
          <div style={{ position: 'relative', height: 10, background: '#23262C', borderRadius: 5 }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(r.v / max) * 100}%`, background: r.color, borderRadius: 5 }} />
            {r.target !== undefined && <div style={{ position: 'absolute', top: -3, bottom: -3, width: 2, left: `calc(${(r.target / max) * 100}% - 1px)`, background: '#C9CDD4', borderRadius: 1 }} />}
          </div>
          <span className="small num" style={{ textAlign: 'right' }}><b>{fmt(r.v)}</b>{r.target !== undefined && <span className="muted">/{fmt(r.target)}</span>}</span>
        </div>
      ))}
    </div>
  );
}
