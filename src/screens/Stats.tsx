import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, getSecrets, today } from '../lib/store';
import { Seg, C, wDisp, unitW, isKg, fmtDate } from '../components/ui';
import { LineChart, BarChart, HBars, Legend } from '../components/charts';
import { RANGES, Range, rangeDays, strengthWeeks, liftTrends, recentPRs, muscleSetsPerWeek, cardioWeeks, healthPoints, weeklyAverage, dietDays, dietWeeks, targets, weightPoints } from '../lib/stats';
import { METRICS, MetricId, latestHealth, hasHealth } from '../lib/health';
import { trendRate, phaseOf, weightSeries, dateAdd } from '../lib/analytics';
import { cardioPlan } from '../lib/daily';
import { BodyPanel } from './Body';

export type StatsTab = 'strength' | 'cardio' | 'diet' | 'body';
const r0 = (v: number) => Math.round(v);
const kFmt = (v: number) => (v >= 10000 ? `${r0(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(r0(v)));
const wNum = (lb: number) => (isKg() ? lb / 2.20462 : lb);
const COL = { z2: C.orange, intervals: C.blue, other: C.green, protein: C.blue, carbs: C.amber, fat: C.pink, sets: C.lime };

function Tile({ l, v, s, sub }: { l: string; v: React.ReactNode; s?: React.ReactNode; sub?: React.ReactNode }) {
  return <div className="card" style={{ padding: '12px 14px' }}><div className="xs muted">{l}</div><div className="row" style={{ gap: 6, alignItems: 'baseline' }}><span className="b num" style={{ fontSize: 22 }}>{v}</span>{s && <span className="small">{s}</span>}</div>{sub && <div className="xs muted" style={{ marginTop: 2 }}>{sub}</div>}</div>;
}
function Card({ title, right, children, note }: { title: string; right?: React.ReactNode; children: React.ReactNode; note?: string }) {
  return <section className="card col" style={{ gap: 10 }}><div className="between"><span className="b">{title}</span>{right && <span className="xs muted">{right}</span>}</div>{children}{note && <div className="xs muted" style={{ lineHeight: 1.45 }}>{note}</div>}</section>;
}

let lastTab: StatsTab = 'strength';
export default function Stats({ tab: initial }: { tab?: StatsTab }) {
  const nav = useNav();
  useDB();
  const [tab, setTabState] = useState<StatsTab>(initial || lastTab);
  const setTab = (t: StatsTab) => { lastTab = t; setTabState(t); };
  const [range, setRange] = useState<Range>('12w');
  const days = rangeDays(range);
  return (
    <div className="screen fadein">
      <h1 className="h1">Stats</h1>
      <Seg value={tab} onChange={setTab} label="Stats section" options={[['strength', 'Strength'], ['cardio', 'Cardio'], ['diet', 'Diet'], ['body', 'Body']]} />
      {tab !== 'body' && <div className="chips">{RANGES.map(([id, l]) => <button key={id} type="button" aria-pressed={range === id} className={'chip' + (range === id ? ' on' : '')} onClick={() => setRange(id)}>{l}</button>)}</div>}
      {tab === 'strength' && <Strength days={days} />}
      {tab === 'cardio' && <Cardio days={days} onSetup={() => nav.go('health')} />}
      {tab === 'diet' && <Diet days={days} />}
      {tab === 'body' && <Body onLog={() => nav.go('weight')} />}
    </div>
  );
}

function Strength({ days }: { days: number }) {
  const weeks = useMemo(() => strengthWeeks(days), [days]);
  const lifts = useMemo(() => liftTrends(days), [days]);
  const prs = useMemo(() => recentPRs(days), [days]);
  const muscles = useMemo(() => muscleSetsPerWeek(Math.min(days, 84)), [days]);
  const [liftId, setLift] = useState<string | null>(null);
  const lift = lifts.find((l) => l.id === liftId) || lifts[0];
  const done = weeks.filter((w) => w.workouts);
  const avg = (k: 'workouts' | 'sets') => (weeks.length ? weeks.reduce((a, w) => a + w[k], 0) / weeks.length : 0);
  const thisWk = weeks[weeks.length - 1];
  if (!done.length) return <div className="empty">Finish a workout (or import your GRAVL history) to see strength stats.</div>;
  return <>
    <div className="grid2">
      <Tile l="Workouts / week" v={avg('workouts').toFixed(1)} sub={`${thisWk.workouts} this week`} />
      <Tile l="Working sets / week" v={r0(avg('sets'))} sub={`${thisWk.sets} this week`} />
      <Tile l="Volume last week" v={kFmt(wNum((weeks[weeks.length - 2] || thisWk).volume))} s={<span className="muted">{unitW()}</span>} sub={`${kFmt(wNum(thisWk.volume))} so far this week`} />
      <Tile l="New bests" v={prs.length} sub="estimated 1RM PRs in range" />
    </div>
    <Card title="Working sets per week" right="warm-ups not counted">
      <BarChart label="Working sets per week" bars={weeks.map((w) => ({ key: w.week, label: w.label, segs: [{ name: 'Sets', v: w.sets, color: COL.sets }] }))} />
    </Card>
    <Card title="Volume per week" right={`${unitW()} lifted`}>
      <BarChart label="Training volume per week" fmt={(v) => kFmt(wNum(v))} bars={weeks.map((w) => ({ key: w.week, label: w.label, segs: [{ name: 'Volume', v: w.volume, color: '#9FC255' }] }))} />
    </Card>
    {lift && <Card title="Lift progress" right="estimated 1-rep max">
      <div className="hscroll">{lifts.map((l) => <button key={l.id} type="button" aria-pressed={l.id === lift.id} className={'chip' + (l.id === lift.id ? ' on' : '')} onClick={() => setLift(l.id)}>{l.name.replace(/ - Medium Grip$/, '')}</button>)}</div>
      <div className="between small"><span className="muted">{lift.pts.length} sessions</span><span><b className="num">{wDisp(Math.round(lift.pts[lift.pts.length - 1].v))}</b> <span style={{ color: lift.change > 0 ? C.lime : lift.change < 0 ? C.amber : 'var(--muted)' }}>{lift.change >= 0 ? '+' : ''}{r0(lift.change * 100)}%</span></span></div>
      <LineChart label={`${lift.name} estimated 1-rep max`} fmt={(v) => wDisp(Math.round(v), false)} series={[{ name: 'Est. 1RM', color: C.lime, dots: true, points: lift.pts.map((p) => ({ x: p.date, y: p.v })) }]} />
      <div className="xs muted">Best set each session, converted with the Epley formula (sets of 12 reps or fewer).</div>
    </Card>}
    <Card title="Recent bests">
      {prs.length ? prs.map((p) => <div key={p.exId + p.date} className="listrow"><div className="grow"><div className="small">{p.name}</div><div className="xs muted">{fmtDate(p.date, { month: 'short', day: 'numeric' })} · {wDisp(p.w)} × {p.r}</div></div><span className="small b num" style={{ color: C.lime }}>+{r0(((p.v - p.prev) / p.prev) * 100)}%</span></div>) : <div className="small muted">No new bests in this range.</div>}
    </Card>
    <Card title="Sets per week by muscle" right={`${Math.min(days, 84) / 7}-wk avg · | = target`}>
      <HBars fmt={(v) => (v < 10 ? v.toFixed(1).replace(/\.0$/, '') : String(r0(v)))} rows={muscles.map((m) => ({ name: m.name, v: m.v, target: m.target, note: m.focus ? 'FOCUS' : undefined, color: m.v >= m.target ? C.lime : '#6F8A35' }))} />
    </Card>
  </>;
}

function HealthChart({ metric, days, color }: { metric: MetricId; days: number; color: string }) {
  const m = METRICS[metric];
  const pts = healthPoints(metric, days);
  const shown = days > 84 ? weeklyAverage(pts) : pts;
  if (!pts.length) return null;
  const first = shown[0].y, last = shown[shown.length - 1].y, ch = last - first;
  const good = m.better === null ? null : (ch > 0) === (m.better === 'up');
  return (
    <Card title={m.label} right={days > 84 ? 'weekly average' : m.unit}>
      <div className="between small"><span className="muted">Latest {fmtDate(pts[pts.length - 1].x, { month: 'short', day: 'numeric' })}</span><span><b className="num">{m.digits ? pts[pts.length - 1].y.toFixed(m.digits) : Math.round(pts[pts.length - 1].y).toLocaleString()}</b> <span className="muted">{m.unit}</span> {Math.abs(ch) > 0.05 && <span style={{ color: good ? C.lime : C.amber }}>{ch > 0 ? '+' : '−'}{Math.abs(ch).toFixed(m.digits)}</span>}</span></div>
      <LineChart label={`${m.label} over time`} fmt={(v) => (m.digits ? v.toFixed(m.digits) : kFmt(v))} series={[{ name: m.label, color, dots: shown.length < 40, points: shown }]} />
    </Card>
  );
}

function Cardio({ days, onSetup }: { days: number; onSetup: () => void }) {
  const weeks = useMemo(() => cardioWeeks(days), [days]);
  const plan = cardioPlan(today());
  const avg = weeks.length ? weeks.reduce((a, w) => a + w.z2 + w.intervals + w.other, 0) / weeks.length : 0;
  const tw = weeks[weeks.length - 1];
  const vo2 = latestHealth('vo2'), rhr = latestHealth('rhr');
  const health = hasHealth();
  const at = getSecrets().healthAt;
  const steps = healthPoints('steps', days);
  return <>
    <div className="grid2">
      <Tile l="Cardio this week" v={tw ? r0(tw.z2 + tw.intervals + tw.other) : 0} s={<span className="muted">min</span>} sub={`Zone 2 ${plan.z2Done} of ${plan.z2Target} min planned`} />
      <Tile l="Average / week" v={r0(avg)} s={<span className="muted">min</span>} sub={`${weeks.reduce((a, w) => a + w.sessions, 0)} sessions in range`} />
      <Tile l="VO₂ max" v={vo2 ? vo2.value.toFixed(1) : '—'} sub={vo2 ? `Apple Health · ${fmtDate(vo2.date, { month: 'short', day: 'numeric' })}` : 'from Apple Health'} />
      <Tile l="Resting heart rate" v={rhr ? r0(rhr.value) : '—'} s={rhr ? <span className="muted">bpm</span> : undefined} sub={rhr ? `Apple Health · ${fmtDate(rhr.date, { month: 'short', day: 'numeric' })}` : 'from Apple Health'} />
    </div>
    <Card title="Cardio minutes per week" right={`Z2 plan ${plan.z2Target} min`} note="Logged in Forge, plus cardio workouts brought in from Apple Health.">
      <BarChart label="Cardio minutes per week by type" target={{ y: plan.z2Target, label: 'Zone 2 plan' }} bars={weeks.map((w) => ({ key: w.week, label: w.label, segs: [{ name: 'Zone 2', v: w.z2, color: COL.z2 }, { name: 'Intervals', v: w.intervals, color: COL.intervals }, { name: 'Other', v: w.other, color: COL.other }] }))} />
    </Card>
    {!health ? (
      <button type="button" className="card col" style={{ gap: 6, textAlign: 'left', borderColor: '#3B4E78' }} onClick={onSetup}>
        <span className="b">Bring in Apple Health</span>
        <span className="small muted" style={{ lineHeight: 1.45 }}>See VO₂ max, resting heart rate, HRV, steps and Apple Watch exercise minutes here. Set up a one-time iPhone Shortcut ›</span>
      </button>
    ) : <>
      <HealthChart metric="vo2" days={days} color={C.orange} />
      <HealthChart metric="rhr" days={days} color={C.pink} />
      <HealthChart metric="hrv" days={days} color={C.green} />
      {weeks.some((w) => w.appleDays) && <Card title="Apple exercise minutes" right="per week, all activity">
        <BarChart label="Apple Watch exercise minutes per week" bars={weeks.map((w) => ({ key: w.week, label: w.label, segs: [{ name: 'Exercise', v: w.apple, color: C.green }] }))} />
      </Card>}
      {steps.length > 0 && <Card title="Steps" right={days > 28 ? 'daily average per week' : 'per day'}>
        <BarChart label="Steps" fmt={kFmt} bars={(days > 28 ? weeklyAverage(steps) : steps).map((p) => ({ key: p.x, label: fmtDate(p.x, { month: 'short', day: 'numeric' }), segs: [{ name: 'Steps', v: p.y, color: C.blue }] }))} />
      </Card>}
      <button type="button" className="listrow" onClick={onSetup}><div className="grow"><div className="small">Apple Health</div><div className="xs muted">{at ? `Last import ${fmtDate(new Date(at).toISOString().slice(0, 10), { month: 'short', day: 'numeric' })}` : 'Imported'} · import again or change setup</div></div><span className="chev">›</span></button>
    </>}
  </>;
}

function Diet({ days }: { days: number }) {
  const tg = targets();
  const daily = days <= 84;
  const dd = useMemo(() => dietDays(Math.min(days, 84)), [days]);
  const wk = useMemo(() => dietWeeks(days), [days]);
  const rows = daily ? dd.map((d) => ({ key: d.date, label: fmtDate(d.date, { month: 'short', day: 'numeric' }), ...d })) : wk.map((w) => ({ key: w.date, ...w }));
  const L = (daily ? dd : wk).filter((x) => x.logged);
  const avg = (k: 'kcal' | 'p' | 'c' | 'f' | 'fib') => (L.length ? L.reduce((a, x) => a + x[k], 0) / L.length : 0);
  const hit = dd.filter((x) => x.logged && x.p >= tg.p).length, loggedDays = dd.filter((x) => x.logged).length;
  const w = useMemo(() => weightPoints(days), [days]);
  const rate = trendRate(weightSeries(), 21);
  if (!L.length) return <div className="empty">Log some food to see diet stats.</div>;
  const pk = avg('p') * 4, ck = avg('c') * 4, fk = avg('f') * 9, tot = pk + ck + fk || 1;
  const tk = tg.p * 4 + tg.c * 4 + tg.f * 9 || 1;
  return <>
    <div className="grid2">
      <Tile l="Calories / day" v={r0(avg('kcal')).toLocaleString()} s={<span style={{ color: 'var(--muted)' }}>/ {tg.kcal.toLocaleString()}</span>} sub={`${avg('kcal') >= tg.kcal ? '+' : '−'}${Math.abs(r0(avg('kcal') - tg.kcal))} vs target`} />
      <Tile l="Protein / day" v={`${r0(avg('p'))} g`} s={<span className="muted">/ {tg.p}</span>} sub={`Goal hit ${hit} of ${loggedDays} days`} />
      <Tile l="Fiber / day" v={`${r0(avg('fib'))} g`} s={<span className="muted">/ {tg.fib}</span>} />
      <Tile l="Days logged" v={`${loggedDays}`} s={<span className="muted">of {Math.min(days, 84)}</span>} sub={daily ? 'in range' : 'last 12 weeks'} />
    </div>
    <Card title="Calories by macro" right={daily ? 'per day' : 'daily average per week'} note="Protein and carbs are 4 kcal per gram, fat 9. Days with nothing logged are left empty.">
      <BarChart label="Calories per day split by protein, carbs and fat" target={{ y: tg.kcal, label: `Target ${tg.kcal.toLocaleString()}` }} fmt={kFmt}
        bars={rows.map((x) => ({ key: x.key, label: x.label, segs: [{ name: 'Protein', v: x.p * 4, color: COL.protein }, { name: 'Carbs', v: x.c * 4, color: COL.carbs }, { name: 'Fat', v: x.f * 9, color: COL.fat }] }))} />
    </Card>
    <Card title="Protein" right={`goal ${tg.p} g`}>
      <BarChart label="Protein grams per day against goal" target={{ y: tg.p, label: `${tg.p} g` }} legend={false}
        bars={rows.map((x) => ({ key: x.key, label: x.label, faded: x.p < tg.p, segs: [{ name: 'Protein', v: x.p, color: COL.protein }] }))} fmt={(v) => `${r0(v)}`} />
      <Legend items={[['Goal hit', COL.protein], ['Under goal', '#3B4E78']]} />
    </Card>
    <Card title="Macro split" right="share of calories">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto auto', gap: '8px 14px', alignItems: 'center' }} className="small">
        <span className="xs muted">Macro</span><span className="xs muted" style={{ textAlign: 'right' }}>Avg / day</span><span className="xs muted" style={{ textAlign: 'right' }}>You</span><span className="xs muted" style={{ textAlign: 'right' }}>Target</span>
        {([['Protein', avg('p'), pk, tg.p * 4, COL.protein], ['Carbs', avg('c'), ck, tg.c * 4, COL.carbs], ['Fat', avg('f'), fk, tg.f * 9, COL.fat], ['Fiber', avg('fib'), 0, 0, C.green]] as [string, number, number, number, string][]).map(([n, g, k, t, c]) => <React.Fragment key={n}>
          <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: c }} />{n}</span>
          <span className="num" style={{ textAlign: 'right' }}>{r0(g)} g</span>
          <span className="num b" style={{ textAlign: 'right' }}>{k ? `${r0((k / tot) * 100)}%` : ''}</span>
          <span className="num muted" style={{ textAlign: 'right' }}>{t ? `${r0((t / tk) * 100)}%` : `${tg.fib} g`}</span>
        </React.Fragment>)}
      </div>
    </Card>
    {w.trend.length > 1 && <Card title="Weight alongside" right={rate ? `${rate.lbPerWeek >= 0 ? '+' : '−'}${wDisp(Math.abs(rate.lbPerWeek))}/wk · ${phaseOf(rate.pctPerWeek)}` : ''}
      note={`Average intake ${r0(avg('kcal')).toLocaleString()} kcal vs estimated maintenance ${tg.maintenance.toLocaleString()} (${tg.maintenanceSource}).`}>
      <LineChart label="Weight trend" fmt={(v) => wDisp(v, false)} series={[{ name: 'Trend', color: '#F3F4F6', points: w.trend }, { name: 'Weigh-ins', color: '#6B717C', dots: true, noLine: true, points: w.daily }]} />
    </Card>}
  </>;
}

function Body({ onLog }: { onLog: () => void }) {
  const [range, setRange] = useState<Range>('12w');
  const w = useMemo(() => weightPoints(rangeDays(range)), [range]);
  const rate = trendRate(weightSeries());
  const last = w.trend[w.trend.length - 1];
  return <>
    <Card title="Weight" right={rate ? `${phaseOf(rate.pctPerWeek)} · ${rate.lbPerWeek >= 0 ? '+' : '−'}${wDisp(Math.abs(rate.lbPerWeek))}/wk` : ''}>
      {last && <div className="small muted">Trend <b className="num" style={{ color: 'var(--text)' }}>{wDisp(last.y)}</b> · {fmtDate(last.x, { month: 'short', day: 'numeric' })}</div>}
      <div className="chips">{RANGES.map(([id, l]) => <button key={id} type="button" aria-pressed={range === id} className={'chip' + (range === id ? ' on' : '')} onClick={() => setRange(id)}>{l}</button>)}</div>
      <LineChart label="Weight trend and weigh-ins" fmt={(v) => wDisp(v, false)} series={[{ name: 'Trend', color: '#F3F4F6', points: w.trend }, { name: 'Weigh-ins', color: '#6B717C', dots: true, noLine: true, points: w.daily }]} />
      <button type="button" className="btn" onClick={onLog}>Log or edit weigh-ins</button>
    </Card>
    <BodyPanel />
  </>;
}
