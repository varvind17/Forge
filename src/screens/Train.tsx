import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, setSettings, put, list } from '../lib/store';
import { planWorkout, workoutFromPlan, activeWorkout, programById, nextDay, similarExercises, SLOTS } from '../lib/programs';
import { currentLevel } from '../lib/analytics';
import { FOCUS_GROUPS, FOCUS_OPTIONS, activeGym, muscleLabel, exById } from '../lib/exercises';
import { I, Icon, Sheet, wDisp, C, ListRow } from '../components/ui';
import { keepAwake } from '../lib/sound';

const monthKey = () => new Date().toISOString().slice(0, 7);
const monthName = () => new Date().toLocaleDateString(undefined, { month: 'long' });

export default function Train({ mins: initMins }: { mins?: number }) {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const [mins, setMins] = useState(initMins || st.defaultLength);
  const p = programById(st.programId);
  const nd = nextDay(p);
  const [dayKey, setDayKey] = useState(nd.day.key);
  const plan = useMemo(() => planWorkout(mins, p.id, dayKey), [mins, dayKey, db]);
  const lvl = currentLevel();
  const g = activeGym();
  const active = activeWorkout();
  const [swapFor, setSwapFor] = useState<{ slot: string; exId: string } | null>(null);
  const [pickFocus, setPickFocus] = useState(false);
  const needFocus = st.focusMonth !== monthKey();
  const [focusDraft, setFocusDraft] = useState<string[]>(st.focus);
  const sets = plan.items.reduce((a, it) => a + it.sets.filter((s) => !s.warm).length, 0);

  const start = () => { const w = workoutFromPlan(plan); put('workouts', w); keepAwake(true); nav.go('workout', { id: w.id }); };
  const saveFocus = () => { setSettings({ focus: focusDraft.slice(0, 2), focusMonth: monthKey() }); setPickFocus(false); };

  return (
    <div className="screen fadein">
      <div>
        <h1 className="h1">Next workout</h1>
        <button type="button" className="back" onClick={() => nav.go('programs')}>{p.name}{p.id === '531' && plan.cycleWeek !== undefined ? ` · Week ${plan.cycleWeek + 1}` : ''} ›</button>
      </div>

      {active && (
        <button type="button" className="card between" style={{ borderColor: '#6F8A35', background: '#20241A', textAlign: 'left' }} onClick={() => nav.go('workout', { id: active.id })}>
          <div><div className="label" style={{ color: C.lime }}>In progress</div><div className="b">{active.title}</div></div><span className="btn primary sm">Resume</span>
        </button>
      )}

      {(needFocus || pickFocus) ? (
        <div className="card col" style={{ borderColor: '#6F8A35' }}>
          <div className="b">Pick {monthName()}'s two focus muscles</div>
          <div className="small muted">They get about 40% more weekly sets; everything else is held at maintenance.</div>
          <div className="chips">{FOCUS_OPTIONS.map((f) => {
            const on = focusDraft.includes(f);
            return <button key={f} type="button" aria-pressed={on} className={'chip' + (on ? ' lime' : '')} onClick={() => setFocusDraft(on ? focusDraft.filter((x) => x !== f) : [...focusDraft, f].slice(-2))}>{on ? '✓ ' : ''}{f}</button>;
          })}</div>
          <div className="row"><button type="button" className="btn primary grow" disabled={focusDraft.length === 0} onClick={saveFocus}>Save focus</button>
            <button type="button" className="btn" onClick={() => { setSettings({ focusMonth: monthKey(), focus: [] }); setPickFocus(false); }}>No focus</button></div>
        </div>
      ) : (
        <div className="card between">
          <div><div className="label">{monthName()} focus</div><div className="row" style={{ marginTop: 6, gap: 6 }}>{st.focus.length ? st.focus.map((f) => <span key={f} className="chip" style={{ borderColor: C.lime, color: C.lime }}>{f}</span>) : <span className="small muted">None</span>}</div></div>
          <button type="button" className="btn sm" onClick={() => { setFocusDraft(st.focus); setPickFocus(true); }}>Change</button>
        </div>
      )}

      <section className="col">
        <div className="between"><span className="label">Where are you training?</span><button type="button" className="back" onClick={() => nav.go('gym', { id: g.id })}>Edit equipment ›</button></div>
        <div className="chips">
          {list('gyms').map((x) => <button key={x.id} type="button" aria-pressed={x.id === g.id} className={'chip' + (x.id === g.id ? ' on' : '')} onClick={() => setSettings({ activeGymId: x.id })}>{x.name}</button>)}
          <button type="button" className="chip" style={{ borderStyle: 'dashed' }} onClick={() => nav.go('gym', { id: null })}>+ New</button>
        </div>
      </section>

      <section className="col" style={{ gap: 6 }}>
        <div className="between"><label htmlFor="len" className="label">Length</label><span className="display" style={{ fontSize: 20, fontWeight: 600 }}>{mins} min</span></div>
        <input id="len" type="range" min={20} max={90} step={5} value={mins} onChange={(e) => setMins(+e.target.value)} style={{ width: '100%', accentColor: C.lime }} />
      </section>

      <section className="col" style={{ gap: 6 }}>
        <span className="label">Day</span>
        <div className="chips">{p.days.map((d) => <button key={d.key} type="button" aria-pressed={d.key === dayKey} className={'chip' + (d.key === dayKey ? ' on' : '')} onClick={() => setDayKey(d.key)}>{d.title}{d.key === nd.day.key ? ' · next' : ''}</button>)}</div>
      </section>

      <section className="card col">
        <div className="row">
          <span style={{ width: 40, height: 40, borderRadius: 20, background: C.lime, color: '#0B0C0E', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18 }} className="display">{lvl.level}</span>
          <div className="grow"><div className="b">Level {lvl.level} · {lvl.tier}</div><div className="small muted">{lvl.need - lvl.into} XP to Level {lvl.level + 1}{lvl.nextTier ? ` · ${lvl.nextTier === 5 ? 'Intermediate' : 'Advanced'} at Lv ${lvl.nextTier}` : ''}</div></div>
        </div>
        <div className="bar"><div style={{ width: `${(lvl.into / lvl.need) * 100}%`, background: C.lime }} /></div>
        <div className="xs muted">100 XP per lift, 50 per cardio session, 40 per yoga session. Higher tiers unlock harder exercises and more weekly volume.</div>
      </section>

      <section className="col" style={{ gap: 0 }}>
        <div className="between" style={{ marginBottom: 4 }}><span className="label">Preview · {sets} sets · ~{plan.minutes} min</span><span className="xs muted">Tap to swap</span></div>
        {plan.items.map((it, i) => (
          <button key={i} type="button" className="listrow" onClick={() => setSwapFor({ slot: it.slot, exId: it.ex.id })}>
            <div className="grow"><div>{it.ex.n}</div><div className="xs muted">{it.ex.p.map(muscleLabel).join(', ')}{it.note ? ` · ${it.note}` : ''}</div></div>
            <span className="small num" style={{ color: '#C9CDD4', textAlign: 'right' }}>{it.sets.filter((s) => !s.warm).length} × {it.lo === it.hi ? it.lo : `${it.lo}–${it.hi}`}<br /><span className="xs muted">{it.sets.find((s) => !s.warm)?.tw ? wDisp(it.sets.find((s) => !s.warm)!.tw) : it.ex.eq === 'body only' ? 'bodyweight' : it.ex.eq === 'bands' ? 'band' : 'pick weight'}</span></span>
          </button>
        ))}
        {!plan.items.length && <div className="empty">No exercises fit this equipment. Add equipment to this preset.</div>}
      </section>

      <button type="button" className="btn primary lg" disabled={!!active || !plan.items.length} onClick={start}>{active ? 'Finish your current workout first' : 'Start workout'}</button>

      <div className="card tight">
        <ListRow title="Cardio plan" sub="Zone 2 and intervals" onClick={() => nav.go('cardio')} />
        <ListRow title="Exercise library" sub={`${'All exercises, how-tos and your own'}`} onClick={() => nav.go('library')} />
        <ListRow title="Past workouts" sub={`${list('workouts').filter((w) => w.status === 'done').length} logged`} onClick={() => nav.go('history')} />
        <ListRow title="Gym presets" sub="Equipment for each place you train" onClick={() => nav.go('gyms')} />
      </div>

      <Sheet open={!!swapFor} onClose={() => setSwapFor(null)} label="Swap exercise">
        {swapFor && <>
          <div className="b">Swap {exById(swapFor.exId)?.n}</div>
          <div className="xs muted">Your pick is used for this slot ({SLOTS[swapFor.slot]?.label}) in future workouts too.</div>
          <div className="col" style={{ gap: 0 }}>
            {similarExercises(swapFor.exId, g, 2).map((e) => (
              <button key={e.id} type="button" className="listrow" onClick={() => { setSettings((s) => ({ slotPrefs: { ...s.slotPrefs, [swapFor.slot]: e.id } })); setSwapFor(null); }}>
                <div className="grow"><div>{e.n}</div><div className="xs muted">{e.eq} · {['beginner', 'intermediate', 'advanced'][e.lv]}</div></div><span className="chev">›</span>
              </button>
            ))}
          </div>
          {st.slotPrefs[swapFor.slot] && <button type="button" className="btn" onClick={() => { setSettings((s) => { const x = { ...s.slotPrefs }; delete x[swapFor.slot]; return { slotPrefs: x }; }); setSwapFor(null); }}>Reset to default</button>}
        </>}
      </Sheet>
    </div>
  );
}
