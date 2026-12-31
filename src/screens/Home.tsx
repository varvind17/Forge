import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, today, list, setSettings } from '../lib/store';
import { ActivityRings, I, Icon, wDisp, wIn, unitW, toast, C } from '../components/ui';
import { rings, cardioPlan, yogaSuggestion, dayKind, tomorrowKind, dailyMobility, liftOn, cardioMinutes, yogaMinutes, DayKind, MOBILITY_MIN } from '../lib/daily';
import { currentLevel, weightSeries, trendRate, phaseOf, daysBetween } from '../lib/analytics';
import { planWorkout, workoutFromPlan, activeWorkout, programById } from '../lib/programs';
import { muscleLabel } from '../lib/exercises';
import { flowSeconds } from '../data/yoga';
import { nextRun, segMinutes } from '../lib/runplans';
import { dayTotals, targets } from '../lib/nutrition';
import { hasKey, weeklyCheckin } from '../lib/claude';
import { keepAwake } from '../lib/sound';
import { cardioOptions } from '../lib/cardioMenu';
import { LogActivitySheet, markCardioDone, markYogaDone } from '../components/logActivity';
import { syncNow, onSync, syncState, dropboxConnected } from '../lib/dropbox';
import { getSecrets } from '../lib/store';

// Cloud button: tap to sync with Dropbox now. The dot shows the last result (green synced, amber error).
function SyncButton() {
  const nav = useNav();
  const [st, setSt] = React.useState(syncState());
  React.useEffect(() => { const off = onSync(setSt); return () => { off(); }; }, []);
  const connected = dropboxConnected();
  const lastAt = st.at || getSecrets().lastSync;
  const ago = lastAt ? Math.round((Date.now() - lastAt) / 60000) : null;
  const agoText = ago === null ? 'never' : ago < 1 ? 'just now' : ago < 60 ? `${ago} min ago` : ago < 1440 ? `${Math.round(ago / 60)} h ago` : `${Math.round(ago / 1440)} d ago`;
  const tap = async () => {
    if (!connected) { toast('Connect Dropbox in Settings to sync'); nav.go('settings'); return; }
    await syncNow();
    const s = syncState();
    toast(s.error ? `Sync failed: ${s.error}` : 'Synced with Dropbox');
  };
  const dot = !connected ? null : st.error ? C.amber : lastAt ? C.lime : null;
  return (
    <button type="button" className="iconbtn" style={{ position: 'relative' }} onClick={tap} disabled={st.busy}
      aria-label={!connected ? 'Sync: Dropbox not connected' : st.busy ? 'Syncing' : `Sync now, last synced ${agoText}`}>
      <span className={st.busy ? 'spin' : ''} style={{ display: 'flex' }}><I d={st.busy ? Icon.sync : Icon.cloud} /></span>
      {dot && !st.busy && <span style={{ position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, background: dot, border: '2px solid var(--bg)' }} />}
    </button>
  );
}

export default function Home() {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const [mins, setMins] = useState(st.defaultLength);
  const d = today();
  const r = rings(d);
  const lvl = currentLevel();
  const series = weightSeries();
  const todayW = list('weights').find((w) => w.date === d);
  const rate = trendRate(series);
  const [wIn_, setW] = useState('');
  const plan = useMemo(() => planWorkout(mins), [mins, db]);
  const active = activeWorkout();
  const cp = cardioPlan(d);
  const ys = yogaSuggestion();
  const dk = dayKind(d);
  const kind = dk.kind;
  const mob = dailyMobility(d);
  const [logOpen, setLogOpen] = useState<null | 'cardio' | 'yoga'>(null);
  const menu = useMemo(() => cardioOptions(d), [db, d]);
  const sugg = menu.options.find((o) => o.id === menu.suggested)!;
  const tmr = tomorrowKind(d);
  const lifted = liftOn(d);
  const cMin = cardioMinutes(d);
  const nr = nextRun(d);
  const runToday = list('cardio').find((c) => c.date === d && !!c.plan);
  const pickDay = (k: DayKind) => setSettings((x) => {
    const p: Record<string, DayKind> = {};
    for (const [dd, v] of Object.entries(x.dayPlan || {})) if (daysBetween(dd, d) <= 60) p[dd] = v; // keep two months
    if (k === dk.auto && !lifted && cMin < 15) delete p[d]; else p[d] = k;
    return { dayPlan: p };
  });
  const tot = dayTotals(d), tg = targets();
  const monthClosed = (() => { let n = 0; const pre = d.slice(0, 7); for (let i = 1; i <= 31; i++) { const dd = `${pre}-${String(i).padStart(2, '0')}`; if (dd > d) break; if (rings(dd).closed) n++; } return n; })();
  const h = new Date().getHours();
  const greet = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  const [checkin, setCheckin] = useState<string | null>(null);

  const logWeight = () => {
    const v = parseFloat(wIn_);
    if (!(v > 0)) return;
    put('weights', { id: 'w' + d, u: 0, date: d, lb: wIn(v) });
    setW(''); toast('Weight logged');
  };
  const start = () => {
    const w = workoutFromPlan(plan);
    put('workouts', w);
    keepAwake(true);
    nav.go('workout', { id: w.id });
  };
  const muscles = Array.from(new Set(plan.items.flatMap((it) => it.ex.p))).slice(0, 4).map(muscleLabel).join(', ');
  const nextMuscles = new Set(plan.items.slice(0, 4).flatMap((it) => it.ex.p));
  const highForNext = ys.high.filter(([m]) => nextMuscles.has(m) || (ys.strain[m] || 0) >= 90);
  const runCheckin = async () => {
    setCheckin('Thinking…');
    try {
      const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const summary = JSON.stringify({
        workouts: list('workouts').filter((w) => w.date >= since && w.status === 'done').map((w) => ({ date: w.date, title: w.title, sets: w.ex.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0) })),
        cardio: list('cardio').filter((c) => c.date >= since), yoga: list('yoga').filter((y) => y.date >= since).map((y) => ({ date: y.date, minutes: y.minutes })),
        weights: list('weights').filter((w) => w.date >= since).map((w) => ({ date: w.date, lb: w.lb })), targets: tg,
      });
      setCheckin(await weeklyCheckin(summary));
    } catch (e: any) { setCheckin(e.message); }
  };

  return (
    <div className="screen fadein">
      <div className="between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="label">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <h1 className="h1" style={{ marginTop: 4 }}>{greet}{st.name ? `, ${st.name}` : ''}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <SyncButton />
          <button type="button" className="iconbtn" aria-label="Settings" onClick={() => nav.go('settings')}><I d={Icon.gear} /></button>
          <button type="button" className="btn sm" style={{ paddingLeft: 6, background: 'var(--card)' }} onClick={() => nav.go('train')} aria-label={`Level ${lvl.level}, ${lvl.tier}`}>
            <span style={{ width: 26, height: 26, borderRadius: 13, background: C.lime, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I d={Icon.star} size={13} color="#0B0C0E" w={2.6} /></span>Lv {lvl.level}
          </button>
        </div>
      </div>

      <button type="button" className="card row" style={{ gap: 16, textAlign: 'left' }} onClick={() => nav.go('rings')}>
        <ActivityRings size={96} session={r.session} mobility={r.mobility} diet={r.diet} cardioDay={kind === 'cardio'} label={`Today: session ${Math.round(r.session * 100)}%, mobility ${Math.round(r.mobility * 100)}%, diet ${Math.round(r.diet * 100)}%`} />
        <div className="grow col" style={{ gap: 7 }}>
          <Leg c={kind === 'cardio' ? C.orange : C.lime} n={kind === 'lift' ? 'Lift' : kind === 'cardio' ? 'Cardio' : 'Rest day'} v={kind === 'rest' ? '✓' : kind === 'cardio' ? `${cMin} / ${st.cardio.dailyTarget} min` : r.session >= 1 ? 'Done' : '0 / 1'} />
          <Leg c={C.violet} n="Mobility" v={`${Math.min(yogaMinutes(d), 99)} / ${MOBILITY_MIN} min`} />
          <Leg c={C.blue} n="Diet" v={`${Math.round(r.diet * 100)}%`} />
          <span className="xs muted">This month: {monthClosed} day{monthClosed === 1 ? '' : 's'} closed ›</span>
        </div>
      </button>

      <div className="card row" style={{ gap: 12, paddingRight: 12 }}>
        <div className="grow">
          <div className="label">Morning weigh-in</div>
          <button type="button" className="small" style={{ background: 'none', border: 0, padding: 0, marginTop: 4, color: '#C9CDD4', textAlign: 'left' }} onClick={() => nav.go('weight')}>
            {series.length ? <>Trend {wDisp(series[series.length - 1].trend)}{rate ? <> · <span style={{ color: C.blue, fontWeight: 600 }}>{{ cut: 'Cutting', maintain: 'Maintaining', bulk: 'Bulking' }[phaseOf(rate.pctPerWeek)]}</span></> : null} ›</> : 'Log daily for a smoothed trend ›'}
          </button>
        </div>
        {todayW ? <span className="b num">{wDisp(todayW.lb)} ✓</span> : <>
          <input className="input num" style={{ width: 84, textAlign: 'right', fontWeight: 600 }} inputMode="decimal" aria-label={`Today's weight in ${unitW()}`} placeholder={unitW()} value={wIn_} onChange={(e) => setW(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && logWeight()} />
          <button type="button" className="btn primary" onClick={logWeight}>Log</button>
        </>}
      </div>

      {active && (
        <button type="button" className="card between" style={{ borderColor: '#6F8A35', background: '#20241A', textAlign: 'left' }} onClick={() => nav.go('workout', { id: active.id })}>
          <div><div className="label" style={{ color: C.lime }}>In progress</div><div className="b" style={{ marginTop: 2 }}>{active.title}</div></div>
          <span className="btn primary sm">Resume</span>
        </button>
      )}

      {ys.flow && highForNext.length > 0 && (
        <div className="card pill-violet col">
          <div className="row">
            <span style={{ width: 36, height: 36, borderRadius: 12, background: '#2A2340', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><I d={Icon.yoga} color="#C9B8FF" /></span>
            <div className="grow"><div className="b">{highForNext.slice(0, 2).map(([m]) => muscleLabel(m)).join(' & ')} strain is high</div>
              <div className="small" style={{ color: '#B7B0CF' }}>{highForNext.slice(0, 3).map(([m, v]) => `${muscleLabel(m)} ${v}%`).join(' · ')}</div></div>
          </div>
          <div className="row">
            <button type="button" className="btn violet grow" onClick={() => nav.go('yogaPlayer', { flowId: ys.flow!.id })}>{ys.flow.name} · {Math.round(flowSeconds(ys.flow) / 60)} min</button>
            <button type="button" className="btn" style={{ borderColor: '#4A4168' }} onClick={() => nav.go('body')}>Details</button>
          </div>
        </div>
      )}

      <div className="between">
        <h2 style={{ fontSize: 17 }}>Today</h2>
        <div className="seg" role="group" aria-label="Today's session" style={{ width: 'auto' }}>
          {(['lift', 'cardio', 'rest'] as DayKind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'on' : ''} style={{ padding: '0 12px' }} onClick={() => pickDay(k)}>{{ lift: 'Lift', cardio: 'Cardio', rest: 'Rest' }[k]}</button>)}
        </div>
      </div>

      {kind === 'lift' && !active && (lifted ? (
        <div className="card between" style={{ padding: 16 }}>
          <div><div className="label" style={{ color: C.lime }}>Lift day</div><div className="b" style={{ marginTop: 2 }}>Done ✓ · {list('workouts').filter((w) => w.status === 'done' && w.date === d).map((w) => w.title).join(', ')}</div></div>
          <button type="button" className="btn sm" onClick={start}>Another</button>
        </div>
      ) : <>
        <div className="row" role="group" aria-label="Time available" style={{ gap: 6 }}>
          <span className="small muted">Time</span>
          {[20, 30, 45, 60, 90].map((m) => <button key={m} type="button" aria-pressed={mins === m} className={'chip' + (mins === m ? ' on' : '')} style={{ minWidth: 44 }} onClick={() => setMins(m)}>{m}m</button>)}
        </div>
        <div className="card col" style={{ gap: 12, padding: 16 }}>
          <div>
            <div className="label" style={{ color: C.lime }}>Lift day · {programById(plan.programId).name}</div>
            <div className="display" style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>{plan.title}</div>
            <div className="small muted" style={{ marginTop: 2 }}>~{plan.minutes} min with warm-ups · {plan.items.length} exercises · {muscles}</div>
          </div>
          <div className="row">
            <button type="button" className="btn primary grow" onClick={start}><I d={Icon.play} size={14} fill="#0B0C0E" />Start</button>
            <button type="button" className="btn" onClick={() => nav.go('train', { mins })}>Adjust</button>
          </div>
        </div>
      </>)}

      {kind === 'cardio' && (
        <div className="card col" style={{ gap: 6, padding: 16, borderColor: '#5A3A28', background: '#1E1611' }}>
          <button type="button" className="col" style={{ gap: 6, textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit' }} onClick={() => nav.go('cardio')}>
          <div className="label" style={{ color: C.orange }}>Cardio day</div>
          {runToday ? <div className="b">Done ✓ · {runToday.title || 'Plan session'} · {runToday.minutes} min</div> : nr ? <>
            <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{nr.session.title}</div>
            <div className="small muted">{nr.ps.plan.name} · week {nr.ps.weekNo} of {nr.ps.plan.weeks} · {nr.session.segs.some((x) => x.s === 0) ? 'open-ended' : `${segMinutes(nr.session.segs)} min`}</div>
            <span className="btn orange" style={{ marginTop: 6 }}><I d={Icon.play} size={14} fill="#0B0C0E" />Start cardio</span>
          </> : cMin >= st.cardio.dailyTarget ? <div className="b">Done ✓ · {cMin} min</div> : <>
            <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{sugg.title}</div>
            <div className="small muted" style={{ lineHeight: 1.4 }}>{menu.why} Or pick from {menu.options.length - 1} other options.</div>
            <span className="btn orange" style={{ marginTop: 6 }}><I d={Icon.play} size={14} fill="#0B0C0E" />Choose today's cardio</span>
          </>}
          </button>
          {!runToday && cMin < st.cardio.dailyTarget && <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn sm grow" onClick={() => markCardioDone(d)}>Done elsewhere ✓</button>
            <button type="button" className="btn sm grow" onClick={() => setLogOpen('cardio')}>Log an activity</button>
          </div>}
        </div>
      )}

      {kind === 'rest' && (
        <div className="card col" style={{ gap: 4, padding: 16 }}>
          <div className="label">Rest day</div>
          <div className="small muted" style={{ lineHeight: 1.4 }}>An easy walk and the mobility session below are plenty. The lift / cardio rhythm picks up where it left off.</div>
        </div>
      )}

      <div className="card pill-violet col" style={{ gap: 10 }}>
        <div className="between">
          <div className="label" style={{ color: '#C9B8FF' }}>Mobility · {mob.slot === 'AM' ? 'morning' : 'evening'} · optional</div>
          {mob.doneToday && <span className="xs b" style={{ color: C.violet }}>Done ✓ {mob.done} min</span>}
        </div>
        <button type="button" className="row" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit' }} onClick={() => nav.go('yogaPlayer', { flowId: mob.flow.id })}>
          <span style={{ width: 36, height: 36, borderRadius: 12, background: '#2A2340', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I d={Icon.yoga} color="#C9B8FF" /></span>
          <div className="grow"><div className="b">{mob.flow.name} · {Math.round(flowSeconds(mob.flow) / 60)} min</div>
            <div className="xs" style={{ color: '#B7B0CF' }}>{mob.balanceRecently ? 'Mobility today; balance work was yesterday' : 'Balance & proprioception: every other day'}</div></div>
          <span className="btn violet sm">Start</span>
        </button>
        <div className="chips">{mob.alt.map((f) => <button key={f.id} type="button" className="chip" style={{ borderColor: '#4A4168' }} onClick={() => nav.go('yogaPlayer', { flowId: f.id })}>{f.name} · {Math.round(flowSeconds(f) / 60)}m</button>)}</div>
        {!mob.doneToday && <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sm grow" style={{ borderColor: '#4A4168' }} onClick={() => markYogaDone(d)}>Done elsewhere ✓</button>
          <button type="button" className="btn sm grow" style={{ borderColor: '#4A4168' }} onClick={() => setLogOpen('yoga')}>Log my own</button>
        </div>}
      </div>
      <LogActivitySheet open={!!logOpen} onClose={() => setLogOpen(null)} initial={logOpen || 'cardio'} />

      <div className="xs muted" style={{ textAlign: 'center' }}>Tomorrow: {tmr === 'lift' ? `Lift${kind === 'lift' ? '' : ` · ${plan.title}`}` : `Cardio · ${nr ? nr.session.title : 'pick from today\'s options'}`}</div>

      <button type="button" className="card col" style={{ textAlign: 'left', gap: 8 }} onClick={() => nav.go('eat')}>
        <div className="between"><span className="small muted">Protein</span><span className="b num small">{Math.round(tot.p)} / {tg.p} g</span></div>
        <div className="bar" style={{ background: C.blueT }}><div style={{ width: `${Math.min(100, (tot.p / tg.p) * 100)}%`, background: C.blue }} /></div>
        <div className="between xs muted"><span>Calories {Math.round(tot.kcal)} / {tg.kcal}</span><span>Fiber {Math.round(tot.fib)} / {tg.fib} g</span></div>
      </button>

      {st.ai.coach && hasKey() && (
        <div className="card col">
          <div className="between"><span className="b">Weekly check-in</span><button type="button" className="btn sm" onClick={runCheckin}><I d={Icon.sparkle} size={14} />Ask Claude</button></div>
          {checkin && <div className="note" style={{ whiteSpace: 'pre-wrap' }}>{checkin}</div>}
        </div>
      )}
    </div>
  );
}
function Leg({ c, n, v }: { c: string; n: string; v: string }) {
  return <div className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: c }} /><span className="grow small" style={{ color: '#C9CDD4' }}>{n}</span><span className="small b num">{v}</span></div>;
}
