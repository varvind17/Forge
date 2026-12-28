import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, uid, today, list, FoodLog } from '../lib/store';
import { targets, dayTotals, logsFor, dietRing, suggestMeals, mealForHour, allFoods, dietAllows, foodById, mealTotals, DIET_TYPES, Totals } from '../lib/nutrition';
import { dateAdd } from '../lib/analytics';
import { Rings, I, Icon, Back, Sheet, toast, C, Seg, fmtDate, Stepper, PreviewNote, isPreview } from '../components/ui';
import { hasKey, estimateFood, suggestMealAI, FoodItem } from '../lib/claude';
import { BaseFood } from '../data/foods';

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const r0 = (x: number) => Math.round(x);

export default function Eat({ date: d0 }: { date?: string }) {
  const nav = useNav();
  const db = useDB();
  const [date, setDate] = useState(d0 || today());
  const tg = targets();
  const t = dayTotals(date);
  const ring = dietRing(t, tg);
  const logs = logsFor(date);
  const meal = mealForHour();
  const rem: Totals = { kcal: tg.kcal - t.kcal, p: tg.p - t.p, c: tg.c - t.c, f: tg.f - t.f, fib: tg.fib - t.fib };
  const sugg = suggestMeals(meal, rem, 2);
  const [edit, setEdit] = useState<FoodLog | null>(null);
  const [ai, setAi] = useState<string | null>(null);
  const dt = DIET_TYPES.find((x) => x.id === db.settings.diet.type)!;
  const logMeal = (m: typeof sugg[number]) => {
    for (const [id, q] of m.m.parts) { const f = foodById(id)!; put('foodLogs', { id: uid('f'), u: 0, date, meal, name: f.name, qty: q, serving: f.serving, kcal: f.kcal, p: f.p, c: f.c, f: f.f, fib: f.fib, src: 'idea' }); }
    toast(`Logged ${m.m.name}`);
  };
  return (
    <div className="screen fadein">
      <div className="between" style={{ alignItems: 'flex-end' }}>
        <div><h1 className="h1">Eat</h1>
          <div className="row" style={{ gap: 4, marginTop: 2 }}>
            <button type="button" className="back" aria-label="Previous day" onClick={() => setDate(dateAdd(date, -1))}>‹</button>
            <span className="sub">{date === today() ? 'Today' : fmtDate(date)}</span>
            {date < today() && <button type="button" className="back" aria-label="Next day" onClick={() => setDate(dateAdd(date, 1))}>›</button>}
          </div>
        </div>
        <button type="button" className="chip" style={{ color: '#8FB8FF', background: '#1A2233', borderColor: '#2C3A57' }} onClick={() => nav.go('diet')}>{dt.label.split(' — ')[0]} · {cap(db.settings.diet.goal)}</button>
      </div>
      <Seg value="today" options={[['today', 'Today'], ['trends', 'Trends']]} onChange={(v) => v === 'trends' && nav.replace('eatTrends')} />
      <section className="card col" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 16 }}>
          <Rings size={140} label={`Protein ${r0(t.p)} of ${tg.p} g, carbs ${r0(t.c)} of ${tg.c} g, fat ${r0(t.f)} of ${tg.f} g, fiber ${r0(t.fib)} of ${tg.fib} g`} rings={[
            { r: 62, w: 12, color: C.blue, track: C.blueT, v: t.p / tg.p }, { r: 48, w: 12, color: C.amber, track: C.amberT, v: t.c / Math.max(1, tg.c) },
            { r: 34, w: 12, color: C.pink, track: C.pinkT, v: t.f / Math.max(1, tg.f) }, { r: 20, w: 12, color: C.green, track: C.greenT, v: t.fib / tg.fib }]} />
          <div className="grow col" style={{ gap: 9 }}>
            <MLeg c={C.blue} n="Protein" v={t.p} g={tg.p} /><MLeg c={C.amber} n="Carbs" v={t.c} g={tg.c} /><MLeg c={C.pink} n="Fat" v={t.f} g={tg.f} /><MLeg c={C.green} n="Fiber" v={t.fib} g={tg.fib} />
          </div>
        </div>
        <div className="row" style={{ paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          <span className="small muted">Calories</span>
          <div className="bar grow"><div style={{ width: `${Math.min(100, (t.kcal / tg.kcal) * 100)}%`, background: t.kcal > tg.kcal * 1.1 ? C.amber : '#C9CDD4' }} /></div>
          <span className="small b num">{r0(t.kcal)} <span className="muted" style={{ fontWeight: 500 }}>/ {tg.kcal}</span></span>
        </div>
        <button type="button" className="xs muted" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => nav.go('rings')}>Diet ring: <span style={{ color: C.blue, fontWeight: 600 }}>{r0(ring * 100)}%</span> ›</button>
      </section>

      <div className="grid4">
        <QBtn l="Search" d={Icon.search} onClick={() => nav.go('addFood', { date, mode: 'search' })} />
        <QBtn l="Scan" d={Icon.barcode} onClick={() => nav.go('addFood', { date, mode: 'scan' })} />
        <QBtn l="Describe" d={Icon.mic} onClick={() => nav.go('addFood', { date, mode: 'describe' })} />
        <QBtn l="Photo" d={Icon.camera} onClick={() => nav.go('addFood', { date, mode: 'photo' })} />
      </div>

      {MEALS.map((m) => {
        const items = logs.filter((l) => l.meal === m);
        const mt = items.reduce((a, l) => ({ p: a.p + l.p * l.qty, k: a.k + l.kcal * l.qty }), { p: 0, k: 0 });
        return (
          <section key={m} className="card tight">
            <div className="between" style={{ padding: '10px 0 4px' }}>
              <span className="b">{cap(m)}</span>
              <span className="xs muted">{items.length ? `${r0(mt.p)} g protein · ${r0(mt.k)} kcal` : ''}</span>
              <button type="button" className="btn sm" onClick={() => nav.go('addFood', { date, meal: m, mode: 'search' })}>+ Add</button>
            </div>
            {items.map((l) => (
              <button key={l.id} type="button" className="listrow" onClick={() => setEdit(l)}>
                <div className="grow"><div className="small">{l.name}</div><div className="xs muted">{l.qty !== 1 ? `${l.qty} × ` : ''}{l.serving} · {r0(l.kcal * l.qty)} kcal · {r0(l.fib * l.qty)} g fiber</div></div>
                <span className="small b" style={{ color: '#8FB8FF' }}>{r0(l.p * l.qty)} g</span>
              </button>
            ))}
          </section>
        );
      })}

      {date === today() && rem.p > 5 && (
        <section className="col" style={{ gap: 8 }}>
          <span className="label">Ideas for {meal} · {dt.label.split(' — ')[0].toLowerCase()}</span>
          {sugg.map((s) => (
            <div key={s.m.id} className="card row" style={{ borderStyle: 'dashed', borderColor: '#3B5590', padding: '10px 10px 10px 14px' }}>
              <div className="grow"><div className="b small">{s.m.name}</div><div className="xs muted">{r0(s.t.p)} g protein · {r0(s.t.fib)} g fiber · {r0(s.t.kcal)} kcal</div></div>
              <button type="button" className="btn blue sm" onClick={() => logMeal(s)}>Log</button>
            </div>
          ))}
          {hasKey() && <button type="button" className="btn" onClick={async () => { setAi('Thinking…'); try { setAi(await suggestMealAI(rem, meal)); } catch (e: any) { setAi(e.message); } }}><I d={Icon.sparkle} size={16} />More ideas from Claude</button>}
          {ai && <div className="infobox" style={{ whiteSpace: 'pre-wrap' }}>{ai}</div>}
        </section>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} label="Edit food">
        {edit && <EditLog log={edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}
function EditLog({ log, onDone }: { log: FoodLog; onDone: () => void }) {
  const [q, setQ] = useState(log.qty);
  const [meal, setMeal] = useState(log.meal);
  return <>
    <div className="b">{log.name}</div><div className="xs muted">{log.serving} · per serving {r0(log.kcal)} kcal, {r0(log.p)} g protein</div>
    <div className="between"><span>Servings</span><Stepper value={q} step={0.25} min={0.25} onChange={setQ} label="servings" /></div>
    <div className="chips">{MEALS.map((m) => <button key={m} type="button" className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>{cap(m)}</button>)}</div>
    <button type="button" className="btn primary lg" onClick={() => { put('foodLogs', { ...log, qty: q, meal }); onDone(); }}>Save</button>
    <button type="button" className="btn danger" onClick={() => { remove('foodLogs', log.id); onDone(); }}>Remove</button>
  </>;
}
const MLeg = ({ c, n, v, g }: { c: string; n: string; v: number; g: number }) => <div className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: c }} /><span className="grow small" style={{ color: '#C9CDD4' }}>{n}</span><span className="small b num">{r0(v)}<span className="xs muted" style={{ fontWeight: 500 }}> / {g} g</span></span></div>;
const QBtn = ({ l, d, onClick }: { l: string; d: React.ReactNode; onClick: () => void }) => <button type="button" onClick={onClick} style={{ height: 68, border: '1px solid #2A2D33', borderRadius: 16, background: 'var(--card)', fontSize: 12, fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I d={d} size={22} />{l}</button>;

// ---------- add food ----------
type Pick = { name: string; serving: string; kcal: number; p: number; c: number; f: number; fib: number; src: string; tags?: string[] };
export function AddFood({ date = today(), meal: m0, mode: mode0 = 'search' }: { date?: string; meal?: string; mode?: string }) {
  const nav = useNav();
  const db = useDB();
  const [meal, setMeal] = useState(m0 || mealForHour());
  const [mode, setMode] = useState(mode0);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Pick | null>(null);
  const [qty, setQty] = useState(1);
  const [online, setOnline] = useState<Pick[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [desc, setDesc] = useState('');
  const [est, setEst] = useState<FoodItem[] | null>(null);
  const recent = useMemo(() => {
    const seen = new Map<string, Pick>();
    for (const l of list('foodLogs').sort((a, b) => b.u - a.u)) if (!seen.has(l.name)) seen.set(l.name, { name: l.name, serving: l.serving, kcal: l.kcal, p: l.p, c: l.c, f: l.f, fib: l.fib, src: 'recent' });
    return Array.from(seen.values()).slice(0, 8);
  }, [db.foodLogs]);
  const local: Pick[] = useMemo(() => allFoods().filter((f) => dietAllows(f.tags)).filter((f) => !q || q.toLowerCase().split(/\s+/).every((w) => f.name.toLowerCase().includes(w))).map((f) => ({ ...f, src: 'built-in' })), [q, db.foods, db.settings.diet]);
  const add = (p: Pick, n = qty, back = true) => {
    put('foodLogs', { id: uid('f'), u: 0, date, meal, name: p.name, qty: n, serving: p.serving, kcal: p.kcal, p: p.p, c: p.c, f: p.f, fib: p.fib, src: p.src });
    toast(`Added ${p.name}`); setSel(null); setQty(1);
    if (back) nav.back();
  };
  const searchOnline = async () => {
    if (!q.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const u = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=product_name,brands,nutriments,serving_size,code`;
      const j = await (await fetch(u)).json();
      setOnline((j.products || []).map(offToPick).filter(Boolean));
    } catch { setMsg('Online search failed. Check your connection.'); }
    setBusy(false);
  };
  const lookupBarcode = async (code: string) => {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,serving_size,code`)).json();
      const p = j.product ? offToPick(j.product) : null;
      if (p) { setSel(p); setQty(1); } else setMsg('Product not found. Try searching by name, or add it as your own food.');
    } catch { setMsg('Lookup failed. Check your connection.'); }
    setBusy(false);
  };
  const describe = async (image?: { data: string; type: string }) => {
    setBusy(true); setMsg(null); setEst(null);
    try { setEst(await estimateFood(desc, image)); } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  const onPhoto = async (file: File) => { const img = await shrink(file); describe(img); };

  return (
    <div className="screen fadein">
      <Back onClick={nav.back} label="Eat" />
      <h1 className="h1">Add food</h1>
      {mode !== 'search' && mode !== 'custom' && <PreviewNote />}
      <div className="chips">{MEALS.map((m) => <button key={m} type="button" aria-pressed={meal === m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>{cap(m)}</button>)}</div>
      <div className="seg">{[['search', 'Search'], ['scan', 'Scan'], ['describe', 'Describe'], ['photo', 'Photo'], ['custom', 'Own']].map(([id, l]) => <button key={id} type="button" className={mode === id ? 'on' : ''} onClick={() => { setMode(id); setMsg(null); setEst(null); }}>{l}</button>)}</div>

      {mode === 'search' && <>
        <label className="search"><I d={Icon.search} size={18} color="#9BA1AB" /><input placeholder="Search foods" value={q} onChange={(e) => { setQ(e.target.value); setOnline(null); }} onKeyDown={(e) => e.key === 'Enter' && searchOnline()} aria-label="Search foods" /></label>
        {!q && recent.length > 0 && <FoodList title="Recent" items={recent} onPick={(p) => { setSel(p); setQty(1); }} />}
        <FoodList title={q ? 'Matches' : 'Common foods'} items={local.slice(0, q ? 40 : 25)} onPick={(p) => { setSel(p); setQty(1); }} />
        {q && <button type="button" className="btn" disabled={busy} onClick={searchOnline}>{busy ? 'Searching…' : `Search packaged foods for “${q}”`}</button>}
        {online && <FoodList title="Packaged foods (Open Food Facts)" items={online} onPick={(p) => { setSel(p); setQty(1); }} />}
      </>}
      {mode === 'scan' && <Scanner onCode={lookupBarcode} busy={busy} />}
      {mode === 'describe' && <>
        <textarea className="input" rows={3} placeholder="e.g. 2 eggs, a slice of sourdough with butter, and a latte" value={desc} onChange={(e) => setDesc(e.target.value)} aria-label="Describe what you ate" />
        <div className="xs muted">Tip: tap the microphone on your keyboard to dictate. {hasKey() ? 'Claude estimates the nutrition.' : 'Add your Claude API key in Settings to use this.'}</div>
        <button type="button" className="btn primary lg" disabled={busy || !desc.trim() || !hasKey()} onClick={() => describe()}>{busy ? 'Estimating…' : 'Estimate'}</button>
      </>}
      {mode === 'photo' && <>
        <label className="btn primary lg" style={{ cursor: 'pointer', opacity: hasKey() ? 1 : 0.45 }}>
          <I d={Icon.camera} size={18} color="#0B0C0E" />{busy ? 'Estimating…' : 'Take or choose a photo'}
          <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} disabled={!hasKey() || busy} onChange={(e) => e.target.files?.[0] && onPhoto(e.target.files[0])} />
        </label>
        <input className="input" placeholder="Optional note, e.g. 'large bowl, extra paneer'" value={desc} onChange={(e) => setDesc(e.target.value)} />
        {!hasKey() && <div className="xs muted">Add your Claude API key in Settings to estimate from photos.</div>}
      </>}
      {mode === 'custom' && <CustomFood onSaved={(p, log) => (log ? add(p, 1) : toast('Saved to your foods'))} />}
      {msg && <div className="warnbox">{msg}</div>}
      {est && <section className="col">
        <span className="label">Estimate · check and adjust</span>
        {est.map((x, k) => (
          <div key={k} className="card col" style={{ gap: 6 }}>
            <input className="input" value={x.name} onChange={(e) => setEst(est.map((y, j) => (j === k ? { ...y, name: e.target.value } : y)))} />
            <div className="between small"><span className="muted">{x.serving}</span><Stepper value={x.qty} step={0.25} min={0} onChange={(v) => setEst(est.map((y, j) => (j === k ? { ...y, qty: v } : y)))} label="servings" /></div>
            <div className="xs muted">{r0(x.kcal * x.qty)} kcal · {r0(x.p * x.qty)} g protein · {r0(x.c * x.qty)} g carbs · {r0(x.f * x.qty)} g fat · {r0(x.fib * x.qty)} g fiber</div>
          </div>
        ))}
        <button type="button" className="btn primary lg" onClick={() => { est.filter((x) => x.qty > 0).forEach((x) => add({ ...x, src: 'claude' }, x.qty, false)); nav.back(); }}>Add {est.length} item{est.length > 1 ? 's' : ''}</button>
      </section>}

      <Sheet open={!!sel} onClose={() => setSel(null)} label="Add food">
        {sel && <>
          <div className="b">{sel.name}</div><div className="xs muted">{sel.serving} · {sel.src}</div>
          <div className="between"><span>Servings</span><Stepper value={qty} step={0.25} min={0.25} onChange={setQty} label="servings" /></div>
          <div className="grid4">{[['kcal', sel.kcal], ['Protein', sel.p], ['Carbs', sel.c], ['Fiber', sel.fib]].map(([l, v]) => <div key={l as string} style={{ background: 'var(--card2)', borderRadius: 12, padding: '8px 10px' }}><div className="xs muted">{l}</div><div className="b num">{r0((v as number) * qty)}</div></div>)}</div>
          <button type="button" className="btn primary lg" onClick={() => add(sel)}>Add to {meal}</button>
        </>}
      </Sheet>
    </div>
  );
}
function FoodList({ title, items, onPick }: { title: string; items: Pick[]; onPick: (p: Pick) => void }) {
  if (!items.length) return null;
  return <section className="col" style={{ gap: 0 }}><span className="label" style={{ marginBottom: 4 }}>{title}</span>
    {items.map((f, k) => <button key={k} type="button" className="listrow" onClick={() => onPick(f)}><div className="grow"><div className="small">{f.name}</div><div className="xs muted">{f.serving} · {r0(f.kcal)} kcal · {r0(f.fib)} g fiber</div></div><span className="small b" style={{ color: '#8FB8FF' }}>{r0(f.p)} g</span></button>)}
  </section>;
}
function offToPick(p: any): Pick | null {
  const n = p.nutriments || {};
  const ser = n['energy-kcal_serving'] !== undefined;
  const g = (k: string) => +(ser ? n[`${k}_serving`] : n[`${k}_100g`]) || 0;
  const kcal = g('energy-kcal'); if (!p.product_name || !kcal) return null;
  return { name: p.product_name + (p.brands ? ` (${String(p.brands).split(',')[0]})` : ''), serving: ser ? p.serving_size || '1 serving' : '100 g', kcal, p: g('proteins'), c: g('carbohydrates'), f: g('fat'), fib: g('fiber'), src: 'Open Food Facts' };
}
async function shrink(file: File): Promise<{ data: string; type: string }> {
  const url = URL.createObjectURL(file);
  const img = new Image(); img.src = url; await img.decode();
  const s = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return { data: c.toDataURL('image/jpeg', 0.82).split(',')[1], type: 'image/jpeg' };
}
function Scanner({ onCode, busy }: { onCode: (c: string) => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const ctrl = useRef<any>(null);
  useEffect(() => () => ctrl.current?.stop?.(), []);
  const start = async () => {
    setErr(null); setOn(true);
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const r = new BrowserMultiFormatReader();
      ctrl.current = await r.decodeFromVideoDevice(undefined, video.current!, (res) => {
        if (res) { ctrl.current?.stop(); setOn(false); onCode(res.getText()); }
      });
    } catch (e: any) { setErr('Camera unavailable. Type the barcode number instead.'); setOn(false); }
  };
  return <section className="col">
    <div style={{ borderRadius: 16, overflow: 'hidden', background: '#000', aspectRatio: '4 / 3', display: on ? 'block' : 'none' }}><video ref={video} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline /></div>
    {!on && <button type="button" className="btn primary lg" onClick={start}><I d={Icon.barcode} size={18} color="#0B0C0E" />Scan a barcode</button>}
    {on && <button type="button" className="btn" onClick={() => { ctrl.current?.stop(); setOn(false); }}>Stop camera</button>}
    <div className="row"><input className="input num" inputMode="numeric" placeholder="Or type the barcode number" value={code} onChange={(e) => setCode(e.target.value)} /><button type="button" className="btn white" disabled={!code || busy} onClick={() => onCode(code.trim())}>Look up</button></div>
    {err && <div className="warnbox">{err}</div>}
    <div className="xs muted">Nutrition comes from Open Food Facts, a free shared database.</div>
  </section>;
}
function CustomFood({ onSaved }: { onSaved: (p: Pick, log: boolean) => void }) {
  const [f, setF] = useState({ name: '', serving: '1 serving', kcal: '', p: '', c: '', f: '', fib: '' });
  const [tags, setTags] = useState<string[]>([]);
  const ok = f.name.trim() && +f.kcal >= 0;
  const save = (log: boolean) => {
    const rec = { id: uid('food'), u: 0, name: f.name.trim(), serving: f.serving, kcal: +f.kcal || 0, p: +f.p || 0, c: +f.c || 0, f: +f.f || 0, fib: +f.fib || 0, tags };
    put('foods', rec); onSaved({ ...rec, src: 'yours' }, log);
  };
  const field = (k: keyof typeof f, l: string, num = true) => <label className="col" style={{ gap: 4 }}><span className="xs muted">{l}</span><input className="input" inputMode={num ? 'decimal' : 'text'} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return <section className="col">
    {field('name', 'Name', false)}{field('serving', 'Serving size', false)}
    <div className="grid3">{field('kcal', 'Calories')}{field('p', 'Protein g')}{field('c', 'Carbs g')}{field('f', 'Fat g')}{field('fib', 'Fiber g')}</div>
    <div className="col" style={{ gap: 4 }}><span className="xs muted">Contains</span><div className="chips">{['egg', 'dairy', 'fish', 'meat'].map((t) => <button key={t} type="button" className={'chip' + (tags.includes(t) ? ' lime' : '')} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>)}</div></div>
    <div className="row"><button type="button" className="btn primary grow" disabled={!ok} onClick={() => save(true)}>Save &amp; add</button><button type="button" className="btn" disabled={!ok} onClick={() => save(false)}>Save only</button></div>
  </section>;
}

// ---------- trends ----------
export function EatTrends() {
  const nav = useNav();
  const db = useDB();
  const [range, setRange] = useState<'week' | 'month' | '3mo'>('week');
  const tg = targets();
  const end = dateAdd(today(), -1);
  const n = range === 'week' ? 7 : range === 'month' ? 30 : 13;
  const data = useMemo(() => {
    const out: { label: string; p: number; kcal: number; fib: number; c: number; f: number; logged: boolean }[] = [];
    if (range === '3mo') {
      for (let k = n - 1; k >= 0; k--) {
        const days = Array.from({ length: 7 }, (_, j) => dateAdd(end, -(k * 7 + j))).filter((d) => logsFor(d).length);
        const tt = days.map((d) => dayTotals(d));
        const avg = (key: keyof Totals) => (tt.length ? tt.reduce((a, x) => a + x[key], 0) / tt.length : 0);
        out.push({ label: fmtDate(dateAdd(end, -k * 7 - 6), { month: 'short', day: 'numeric' }), p: avg('p'), kcal: avg('kcal'), fib: avg('fib'), c: avg('c'), f: avg('f'), logged: tt.length > 0 });
      }
    } else for (let k = n - 1; k >= 0; k--) {
      const d = dateAdd(end, -k); const t = dayTotals(d);
      out.push({ label: range === 'week' ? fmtDate(d, { weekday: 'narrow' }) : (n - k) % 5 === 1 ? String(new Date(d + 'T12:00').getDate()) : '', ...t, logged: logsFor(d).length > 0 });
    }
    return out;
  }, [range, db.foodLogs]);
  const L = data.filter((x) => x.logged);
  const avg = (k: 'p' | 'kcal' | 'fib' | 'c' | 'f') => (L.length ? L.reduce((a, x) => a + x[k], 0) / L.length : 0);
  const hit = L.filter((x) => x.p >= tg.p).length;
  const over = L.filter((x) => x.kcal > tg.kcal * 1.1).length, under = L.filter((x) => x.kcal < tg.kcal * 0.9).length;
  const unit = range === '3mo' ? 'weeks' : 'days';
  const maxP = Math.max(tg.p * 1.4, ...data.map((x) => x.p));
  const pk = avg('p') * 4, ck = avg('c') * 4, fk = avg('f') * 9, tot = pk + ck + fk || 1;
  const tk = tg.p * 4 + tg.c * 4 + tg.f * 9;
  const gap = n > 10 ? 3 : 10;
  return (
    <div className="screen fadein">
      <div><h1 className="h1">Eat</h1><div className="sub">{range === 'week' ? 'Last 7 days' : range === 'month' ? 'Last 30 days' : 'Last 13 weeks, weekly averages'}</div></div>
      <Seg value="trends" options={[['today', 'Today'], ['trends', 'Trends']]} onChange={(v) => v === 'today' && nav.replace('eat')} />
      <div className="chips">{([['week', 'Week'], ['month', 'Month'], ['3mo', '3 mo']] as const).map(([id, l]) => <button key={id} type="button" className={'chip' + (range === id ? ' on' : '')} onClick={() => setRange(id)}>{l}</button>)}</div>
      {!L.length ? <div className="empty">No food logged in this range yet.</div> : <>
        <div className="grid2">
          <Tile l="Protein avg" v={`${r0(avg('p'))} g`} s={<span style={{ color: '#8FB8FF' }}>{r0((avg('p') / tg.p) * 100)}%</span>} sub={`Goal hit ${hit} of ${L.length} ${unit}`} />
          <Tile l="Calories avg" v={r0(avg('kcal')).toLocaleString()} s={<span style={{ color: avg('kcal') >= tg.kcal ? C.amber : '#8FB8FF' }}>{avg('kcal') >= tg.kcal ? '+' : '−'}{Math.abs(r0(avg('kcal') - tg.kcal))}</span>} sub={`${over} over, ${under} under by 10%+`} />
          <Tile l="Fiber avg" v={`${r0(avg('fib'))} g`} s={<span style={{ color: C.green }}>/ {tg.fib}</span>} />
          <Tile l="Logged" v={`${L.length} of ${n}`} s={<span className="muted">{unit}</span>} />
        </div>
        <section className="card col">
          <div className="between"><span className="b">Protein vs goal</span><span className="xs b" style={{ color: C.blue }}>{tg.p} g goal</span></div>
          <div style={{ position: 'relative', height: 140, display: 'flex', alignItems: 'flex-end', gap }}>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: (tg.p / maxP) * 140, borderTop: `1.5px dashed ${C.blue}` }} />
            {data.map((x, k) => <div key={k} style={{ flex: 1, height: Math.max(2, (x.p / maxP) * 140), borderRadius: n > 10 ? 2 : '6px 6px 2px 2px', background: !x.logged ? '#23262C' : x.p >= tg.p ? C.blue : '#3B4E78' }} />)}
          </div>
          <div style={{ display: 'flex', gap, fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>{data.map((x, k) => <span key={k} style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'visible' }}>{range === '3mo' ? (k % 3 === 0 ? x.label : '') : x.label}</span>)}</div>
        </section>
        <section className="card col">
          <div className="between"><span className="b">Calories vs target</span><span className="xs muted">{tg.kcal.toLocaleString()} / day</span></div>
          <div style={{ position: 'relative', height: 120, display: 'flex', gap }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 60, borderTop: '1px solid #4A4E57' }} />
            {data.map((x, k) => { const d = x.kcal - tg.kcal, h = x.logged ? Math.min(60, (Math.abs(d) / 600) * 60) : 0; return <div key={k} style={{ flex: 1, position: 'relative' }}><div style={{ position: 'absolute', left: 0, right: 0, height: Math.max(x.logged ? 2 : 0, h), ...(d >= 0 ? { bottom: 60, background: C.amber, borderRadius: '3px 3px 0 0' } : { top: 60, background: '#6B8AC9', borderRadius: '0 0 3px 3px' }) }} /></div>; })}
          </div>
          <div className="row xs muted" style={{ gap: 14 }}><span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: C.amber }} />Over</span><span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#6B8AC9' }} />Under</span><span>Scale ±600 kcal</span></div>
        </section>
        <section className="card col">
          <span className="b">Where calories came from</span>
          {[['You', pk / tot, ck / tot, fk / tot], ['Target', (tg.p * 4) / tk, (tg.c * 4) / tk, (tg.f * 9) / tk]].map(([l, a, b, c]) => (
            <div key={l as string} className="row"><span className="xs muted" style={{ width: 48 }}>{l}</span><div style={{ flex: 1, display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 }}><span style={{ width: `${(a as number) * 100}%`, background: C.blue }} /><span style={{ width: `${(b as number) * 100}%`, background: C.amber }} /><span style={{ width: `${(c as number) * 100}%`, background: C.pink }} /></div></div>
          ))}
          <div className="xs muted">Protein {r0((pk / tot) * 100)}% · carbs {r0((ck / tot) * 100)}% · fat {r0((fk / tot) * 100)}% of calories</div>
        </section>
      </>}
    </div>
  );
}
const Tile = ({ l, v, s, sub }: { l: string; v: string; s?: React.ReactNode; sub?: string }) => <div className="card" style={{ padding: '12px 14px' }}><div className="xs muted">{l}</div><div className="b" style={{ fontSize: 20, marginTop: 2 }}>{v} <span style={{ fontSize: 13 }}>{s}</span></div>{sub && <div className="xs muted">{sub}</div>}</div>;
