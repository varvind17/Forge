import React, { useEffect, useState } from 'react';
import { useNav } from '../nav';
import { useDB, setSettings, getSecrets, setSecrets, put, remove, uid, list, exportJSON, mergeDB, replaceDB, getDB, resetAll, Gym } from '../lib/store';
import { PROGRAMS, programById } from '../lib/programs';
import { DIET_TYPES, targets, currentWeightLb, lbToKg } from '../lib/nutrition';
import { EQUIPMENT_GROUPS } from '../lib/exercises';
import { connectDropbox, dropboxConnected, disconnectDropbox, syncNow, onSync, syncState } from '../lib/dropbox';
import { testKey, exercisesForEquipment, hasKey } from '../lib/claude';
import { chime, tick, say, unlockAudio, englishVoices, bestVoice, voiceQuality } from '../lib/sound';
import { Thumb, ImageSheet } from '../components/thumb';
import { eqKey } from '../lib/images';
import { buildLabel, checkForUpdate } from '../lib/update';
import { Back, Toggle, Seg, Stepper, ListRow, I, Icon, toast, C, fmtMin, Chips, ConfirmButton, PreviewNote } from '../components/ui';

const Row = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <div className="listrow"><div className="grow"><div>{title}</div>{sub && <div className="xs muted">{sub}</div>}</div>{children}</div>
);

export default function Settings() {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const sec = getSecrets();
  const [key, setKey] = useState(sec.claudeKey || '');
  const [showKey, setShowKey] = useState(false);
  const [keyState, setKeyState] = useState<string | null>(null);
  const [appKey, setAppKey] = useState(sec.dbxAppKey || '');
  const [sync, setSync] = useState(syncState());
  useEffect(() => { const off = onSync(setSync); return () => { off(); }; }, []);
  const set = (p: any) => setSettings(p);
  const t = (k: keyof typeof st, label: string, sub?: string) => <Row title={label} sub={sub}><Toggle on={!!st[k]} onChange={(v) => set({ [k]: v })} label={label} /></Row>;
  const tai = (k: keyof typeof st.ai, label: string, sub?: string) => <Row title={label} sub={sub}><Toggle on={!!st.ai[k]} onChange={(v) => set({ ai: { ...st.ai, [k]: v } })} label={label} /></Row>;
  const saveKey = async () => {
    setSecrets({ claudeKey: key.trim() || undefined });
    if (!key.trim()) { setKeyState('Removed'); return; }
    setKeyState('Testing…');
    try { await testKey(); setKeyState('Key works'); } catch (e: any) { setKeyState(e.message); }
  };
  const importFile = async (f: File) => {
    try { const j = JSON.parse(await f.text()); replaceDB(mergeDB(getDB(), j), true); toast('Imported and merged'); } catch { toast('That file could not be read'); }
  };
  const download = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `forge-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  const tg = targets();
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} label="Home" />
      <h1 className="h1">Settings</h1>
      <PreviewNote />

      <section className="col"><span className="label">Claude AI</span>
        <div className="card col">
          <label htmlFor="apikey" className="b">Claude API key</label>
          <div className="row"><input id="apikey" className="input" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} />
            <button type="button" className="btn sm" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Show'}</button></div>
          <div className="row"><span style={{ width: 8, height: 8, borderRadius: 4, background: keyState === 'Key works' || (!keyState && sec.claudeKey) ? C.green : '#5A5F68' }} />
            <span className="grow small muted">{keyState || (sec.claudeKey ? 'Saved on this device only' : 'No key saved')}</span>
            <button type="button" className="btn sm white" onClick={saveKey}>Save &amp; test</button></div>
          <label className="col" style={{ gap: 6 }}><span className="small muted">Model</span>
            <select className="input" value={st.ai.model} onChange={(e) => set({ ai: { ...st.ai, model: e.target.value } })}>
              <option value="claude-sonnet-5-6">Claude Sonnet 5.6 (recommended)</option><option value="claude-haiku-5-5">Claude Haiku 5.5 (faster, cheaper)</option><option value="claude-opus-5-6">Claude Opus 5.6 (most capable)</option>
            </select></label>
          <div className="xs muted" style={{ lineHeight: 1.45 }}>The key stays on this device (it is never synced to Dropbox) and is sent only to Anthropic's API, billed to your Anthropic account. Without a key, AI features switch off and everything else still works. Get a key at console.anthropic.com.</div>
        </div>
        <div className="card tight">
          {tai('voice', 'Voice & text commands', 'Understands free-form workout changes')}
          {tai('swaps', 'Smart swaps', 'Suggests exercises for equipment you add')}
          {tai('food', 'Meal photo & text estimates')}
          {tai('coach', 'Weekly check-in', 'A short summary on the Home screen')}
        </div>
      </section>

      <section className="col"><span className="label">Dropbox sync</span>
        <div className="card col">
          {dropboxConnected() ? <>
            <div className="row"><I d={Icon.cloud} color={C.green} /><span className="grow b">Connected</span><button type="button" className="btn sm white" disabled={sync.busy} onClick={() => syncNow().then(() => toast(syncState().error || 'Synced'))}>{sync.busy ? 'Syncing…' : 'Sync now'}</button></div>
            <div className="xs muted">{sync.error ? <span style={{ color: C.red }}>{sync.error}</span> : sec.lastSync ? `Last synced ${new Date(sec.lastSync).toLocaleString()}` : 'Not synced yet'}. Saves to Apps/your app's folder/forge-data.json, plus a daily copy in /backups.</div>
            <button type="button" className="btn sm" onClick={() => { disconnectDropbox(); toast('Disconnected'); }}>Disconnect</button>
          </> : <>
            <div className="small" style={{ lineHeight: 1.45 }}>Syncs your data across devices and keeps daily backups in your Dropbox. One-time setup: create a Dropbox app (Scoped access, App folder) at dropbox.com/developers/apps, give it the files.content.read and files.content.write permissions, add this page's address as a redirect URI, then paste its App key here.</div>
            <div className="xs muted">Redirect URI: <span style={{ color: 'var(--text)', userSelect: 'all' }}>{location.origin + location.pathname}</span></div>
            <div className="row"><input className="input" placeholder="Dropbox App key" value={appKey} onChange={(e) => setAppKey(e.target.value)} autoComplete="off" /><button type="button" className="btn white" disabled={!appKey.trim()} onClick={() => connectDropbox(appKey.trim())}>Connect</button></div>
          </>}
          <div className="row"><button type="button" className="btn sm" onClick={download}>Export file</button>
            <label className="btn sm" style={{ cursor: 'pointer' }}>Import file<input type="file" accept="application/json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} /></label></div>
        </div>
      </section>

      <section className="col"><span className="label">Training</span>
        <div className="card tight">
          <ListRow title="Import workout history from GRAVL" sub="Sets your starting weights from past workouts" onClick={() => nav.go('importGravl')} />
          <ListRow title="Apple Health" sub="VO₂ max, resting heart rate, HRV, steps, cardio workouts" onClick={() => nav.go('health')} />
          <ListRow title="Program" value={programById(st.programId).name} onClick={() => nav.go('programs')} />
          <ListRow title="Gym presets & equipment" value={`${list('gyms').length} presets`} onClick={() => nav.go('gyms')} />
          <Row title="Default workout length"><Stepper value={st.defaultLength} step={5} min={20} max={120} onChange={(v) => set({ defaultLength: v })} label="minutes" fmt={(v) => `${v}m`} /></Row>
          <ListRow title="Monthly focus muscles" value={st.focus.join(', ') || 'None'} onClick={() => nav.go('train')} />
          <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}><span>Starting experience</span><Seg value={st.experience} options={[['novice', 'Novice'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]} onChange={(v) => set({ experience: v })} /></div>
          {t('warmups', 'Add warm-up sets', 'A ramp before the first lift and one lighter set before every other exercise')}
        </div>
      </section>

      <section className="col"><span className="label">Timers &amp; sound</span>
        <div className="card tight">
          {t('autoRest', 'Start rest timer after each set')}
          <Row title="Rest · compound lifts" sub="Squat, press, row, deadlift"><Stepper value={st.rest.compound} step={15} min={30} max={600} fmt={fmtMin} onChange={(v) => set({ rest: { ...st.rest, compound: v } })} label="rest" /></Row>
          <Row title="Rest · isolation"><Stepper value={st.rest.isolation} step={15} min={15} max={300} fmt={fmtMin} onChange={(v) => set({ rest: { ...st.rest, isolation: v } })} label="rest" /></Row>
          {t('beep3', 'Countdown ticks', 'Soft ticks in the last 5 seconds of every timer: rest, yoga holds, cardio intervals')}
          {t('beepEnd', 'Chime when time is up')}
          {t('voice', 'Voice cues', 'Says what\'s next: the next pose, "walk 90 seconds", "go, set 3"')}
          {st.voice && <VoicePicker />}
          <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="between"><span>Volume</span><span className="small muted num">{Math.round((st.vol ?? 0.8) * 100)}%</span></div>
            <input type="range" min={0} max={1} step={0.05} value={st.vol ?? 0.8} aria-label="Sound volume" onChange={(e) => set({ vol: +e.target.value })} onPointerUp={() => { unlockAudio(); chime(); }} style={{ width: '100%', accentColor: C.lime }} />
          </div>
          {t('vibrate', 'Vibrate', 'Where the phone supports it')}
          {t('keepAwake', 'Keep screen awake during timers', 'Workouts, yoga flows and cardio sessions')}
          <Row title="Test sounds"><button type="button" className="btn sm" onClick={() => { unlockAudio(); [5, 4, 3, 2, 1].forEach((n, k) => setTimeout(() => tick(n), k * 1000)); setTimeout(() => { chime(); if (st.voice) setTimeout(() => say('Go. Set 2'), 700); }, 5000); }}>Play</button></Row>
        </div>
        <div className="xs muted" style={{ lineHeight: 1.45 }}>Sounds play over your music without pausing it. Keep the ringer on (silent switch off): iPhone mutes app sounds that mix with music when it's on. Phones pause web apps in the background, so keep Forge open on screen during timers.</div>
      </section>

      <section className="col"><span className="label">Yoga</span>
        <div className="card tight">
          <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}><span>Hold each pose</span><Seg value={String(st.yogaHold || 'auto')} options={[['auto', '30–45 s'], ['30', '30 s'], ['45', '45 s']]} onChange={(v) => set({ yogaHold: v === 'auto' ? 'auto' : +v })} /></div>
          {t('yogaRepeat', 'Second round of long stretches', 'Poses like pigeon and 90/90 come back once more, for about 60–90 s total')}
        </div>
      </section>

      <section className="col"><span className="label">Nutrition</span>
        <div className="card tight">
          <ListRow title="Diet & goals" value={`${DIET_TYPES.find((d) => d.id === st.diet.type)?.label.split(' — ')[0]} · ${st.diet.goal}`} onClick={() => nav.go('diet')} />
          <ListRow title="Daily targets" value={`${tg.kcal} kcal · ${tg.p} g protein`} onClick={() => nav.go('diet')} />
        </div>
      </section>

      <section className="col"><span className="label">Cardio &amp; yoga</span>
        <div className="card tight">
          <ListRow title="Cardio plan" onClick={() => nav.go('cardio')} />
          {t('yogaSuggest', 'Suggest yoga when strain is high')}
          <Row title="Strain threshold"><Stepper value={st.strainThreshold} step={5} min={50} max={95} fmt={(v) => v + '%'} onChange={(v) => set({ strainThreshold: v })} label="threshold" /></Row>
        </div>
      </section>

      <section className="col"><span className="label">Profile &amp; units</span>
        <div className="card tight">
          <Row title="Name"><input className="input" style={{ width: 150 }} value={st.name} onChange={(e) => set({ name: e.target.value })} /></Row>
          <Row title="Height (cm)" sub="For the starting calorie estimate"><input className="input num" style={{ width: 90 }} inputMode="numeric" value={st.heightCm || ''} onChange={(e) => set({ heightCm: +e.target.value || null })} /></Row>
          <Row title="Birth year"><input className="input num" style={{ width: 90 }} inputMode="numeric" value={st.birthYear || ''} onChange={(e) => set({ birthYear: +e.target.value || null })} /></Row>
          <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}><span>Sex (for calorie estimate)</span><Seg value={st.sex || 'none'} options={[['male', 'Male'], ['female', 'Female'], ['none', 'Skip']]} onChange={(v) => set({ sex: v === 'none' ? null : v })} /></div>
          <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}><span>Weight unit</span><Seg value={st.units} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={(v) => set({ units: v })} /></div>
        </div>
      </section>

      <section className="col"><span className="label">Data</span>
        <div className="card tight">
          <div className="listrow"><span className="grow">Delete all data on this device</span><ConfirmButton className="btn sm danger" label="Delete" confirmLabel="Tap again" onConfirm={() => { resetAll(); nav.tab('home'); }} /></div>
        </div>
        <div className="xs dim" style={{ lineHeight: 1.45 }}>Exercise library based on the public-domain free-exercise-db, plus exercises and yoga poses written for this app. Food values are approximate. Packaged foods come from Open Food Facts.</div>
      </section>
      <section className="col"><span className="label">App version</span>
        <div className="card tight">
          <div className="listrow"><div className="grow"><div>Forge · {buildLabel()}</div><div className="xs muted">Updates install by themselves when the app comes back to the screen.</div></div>
            <button type="button" className="btn sm" onClick={async () => { const r = await checkForUpdate(() => false, true); toast(r === 'current' ? "You're on the newest version" : r === 'offline' ? "Couldn't check (offline?)" : 'Updating…'); }}>Check now</button></div>
        </div>
      </section>
    </div>
  );
}

export function Programs() {
  const nav = useNav();
  const db = useDB();
  const [open, setOpen] = useState(db.settings.programId);
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <h1 className="h1">Training program</h1>
      <p className="small muted" style={{ margin: 0, lineHeight: 1.45 }}>Switch any time. Your history, level and personal records carry over; the next workout is rebuilt from the new program.</p>
      {PROGRAMS.map((p) => {
        const on = db.settings.programId === p.id, ex = open === p.id;
        return (
          <div key={p.id} className="card col" style={{ gap: 8, borderColor: on ? C.lime : undefined }}>
            <button type="button" aria-expanded={ex} onClick={() => setOpen(ex ? '' : p.id)} className="between" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }}>
              <div><div className="b" style={{ fontSize: 16 }}>{p.name}</div><div className="xs muted">{p.meta}</div></div>
              {on && <span className="xs b" style={{ background: C.lime, color: '#0B0C0E', borderRadius: 8, padding: '4px 8px' }}>CURRENT</span>}
            </button>
            <p className="note" style={{ margin: 0 }}>{p.summary}</p>
            {ex && <>
              <div className="grid3">{[['Each muscle', p.freq], ['Weekly volume', p.vol], ['Progression', p.prog]].map(([l, v]) => <div key={l} style={{ background: 'var(--card2)', borderRadius: 12, padding: '8px 10px' }}><div style={{ fontSize: 11 }} className="muted">{l}</div><div className="small b">{v}</div></div>)}</div>
              <div className="xs muted"><b style={{ color: 'var(--text)' }}>Days:</b> {p.days.map((d) => d.title).join(' · ')}</div>
              <div className="xs muted"><b style={{ color: 'var(--text)' }}>Trade-off:</b> {p.trade}</div>
              {!on && <button type="button" className="btn primary" onClick={() => { setSettings({ programId: p.id }); toast(`Switched to ${p.name}`); }}>Switch to this program</button>}
            </>}
          </div>
        );
      })}
      <div className="infobox">All programs follow the same evidence-based principles: roughly 10–20 hard sets per muscle per week, training each muscle about twice a week, finishing sets 0–3 reps short of failure, and adding reps or load over time. The named programs are popular community templates rather than tested in trials themselves.</div>
    </div>
  );
}

export function DietSettings() {
  const nav = useNav();
  const db = useDB();
  const d = db.settings.diet;
  const set = (p: Partial<typeof d>) => setSettings({ diet: { ...d, ...p } });
  const tg = targets();
  const [avoid, setAvoid] = useState('');
  const lb = currentWeightLb();
  const rates: [number, string][] = d.goal === 'cut' ? [[0.25, 'Gentle · 0.25%/wk'], [0.5, 'Standard · 0.5%/wk'], [0.75, 'Faster · 0.75%/wk']] : [[0.25, 'Lean · 0.25%/wk'], [0.5, 'Faster · 0.5%/wk']];
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} label="Settings" />
      <h1 className="h1">Diet &amp; goals</h1>
      <section className="col" style={{ gap: 0 }}><span className="label" style={{ marginBottom: 4 }}>Diet type</span>
        <div role="radiogroup" aria-label="Diet type">{DIET_TYPES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={d.type === x.id} className="listrow" onClick={() => set({ type: x.id as any })}>
            <span style={{ width: 20, height: 20, borderRadius: 10, boxSizing: 'border-box', border: d.type === x.id ? `6px solid ${C.lime}` : '2px solid #4A4E57', flex: 'none' }} /><span className="grow">{x.label}</span>
          </button>))}</div>
        <div className="xs muted" style={{ marginTop: 6 }}>Suggested protein sources: {DIET_TYPES.find((x) => x.id === d.type)?.sources}</div>
      </section>
      <section className="col"><span className="label">Foods to avoid</span>
        <div className="chips">{d.avoid.map((a) => <button key={a} type="button" className="chip" onClick={() => set({ avoid: d.avoid.filter((x) => x !== a) })}>{a} ×</button>)}</div>
        <div className="row"><input className="input" placeholder="e.g. mushrooms" value={avoid} onChange={(e) => setAvoid(e.target.value)} /><button type="button" className="btn" onClick={() => { if (avoid.trim()) { set({ avoid: [...d.avoid, avoid.trim()] }); setAvoid(''); } }}>Add</button></div>
      </section>
      <section className="col"><span className="label">Goal</span>
        <Seg value={d.goal} options={[['cut', 'Cut'], ['maintain', 'Maintain'], ['bulk', 'Bulk']]} onChange={(v) => set({ goal: v, rate: v === 'cut' ? 0.5 : 0.25 })} />
        {d.goal !== 'maintain' && <Chips value={String(d.rate)} onChange={(v: string) => set({ rate: +v })} options={rates.map(([v, l]) => [String(v), l] as [string, string])} />}
        <div className="small" style={{ color: '#C9CDD4' }}>{d.goal === 'maintain' ? 'Hold your weight steady (within ±0.25% a week).' : `${d.goal === 'cut' ? 'Lose' : 'Gain'} about ${tg.lbWk.toFixed(1)} lb a week: ${tg.delta > 0 ? '+' : '−'}${Math.abs(tg.delta)} kcal a day.`}</div>
      </section>
      <section className="col"><span className="label">Protein per kg of body weight</span>
        <Chips value={String(d.gkg)} onChange={(v: string) => set({ gkg: +v })} options={['0.8', '1', '1.2', '1.6', '2', '2.2'].map((x) => [x, Number(x).toFixed(1)] as [string, string])} />
        {d.goal === 'cut' && d.gkg < 1.6 && <div className="warnbox">While cutting, research favours 1.6–2.2 g/kg to hold on to muscle. Your choice stays as set.</div>}
        {lb && <div className="xs muted">At your trend weight of {Math.round(lbToKg(lb))} kg that is {tg.p} g a day.</div>}
      </section>
      <section className="col"><span className="label">Other targets</span>
        <div className="card tight">
          <Row title="Fiber (g / day)"><Stepper value={d.fiber} step={1} min={10} max={70} onChange={(v) => set({ fiber: v })} label="fiber" /></Row>
          <Row title="Fat share of calories"><Stepper value={Math.round(d.fatPct * 100)} step={5} min={15} max={50} fmt={(v) => v + '%'} onChange={(v) => set({ fatPct: v / 100 })} label="fat" /></Row>
          <Row title="Adapt calories to my logs" sub="Weekly, from your intake and weight trend"><Toggle on={d.adaptive} onChange={(v) => set({ adaptive: v })} label="Adaptive calories" /></Row>
          <Row title="Maintenance calories" sub={d.maintenance ? 'Set by you' : 'Leave blank to estimate'}><input className="input num" style={{ width: 100 }} inputMode="numeric" placeholder={String(tg.maintenance)} value={d.maintenance || ''} onChange={(e) => set({ maintenance: +e.target.value || null })} /></Row>
        </div>
      </section>
      <section className="card col">
        <span className="b">Your daily targets</span>
        <div className="grid2">
          {[['Calories', tg.kcal.toLocaleString(), '#C9CDD4'], ['Protein', tg.p + ' g', C.blue], ['Carbs', tg.c + ' g', C.amber], ['Fat · Fiber', `${tg.f} g · ${tg.fib} g`, C.pink]].map(([l, v, c]) => <div key={l} style={{ background: 'var(--card2)', borderRadius: 12, padding: '10px 12px' }}><div className="xs" style={{ color: c }}>{l}</div><div className="b" style={{ fontSize: 18 }}>{v}</div></div>)}
        </div>
        <div className="xs muted">Maintenance {tg.maintenance.toLocaleString()} kcal ({tg.maintenanceSource}).</div>
      </section>
    </div>
  );
}

export function GymList() {
  const nav = useNav();
  const db = useDB();
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <h1 className="h1">Gym presets</h1>
      <div className="col" style={{ gap: 0 }}>{list('gyms').map((g) => <ListRow key={g.id} title={g.name + (db.settings.activeGymId === g.id ? ' · active' : '')} sub={`${g.equipment.length + g.custom.length} items${g.dbTo ? ` · dumbbells ${g.dbFrom}–${g.dbTo}` : ''}`} onClick={() => nav.go('gym', { id: g.id })} />)}</div>
      <button type="button" className="btn primary lg" onClick={() => nav.go('gym', { id: null })}>+ New preset</button>
    </div>
  );
}

export function GymEditor({ id }: { id: string | null }) {
  const nav = useNav();
  const db = useDB();
  const cur = id ? db.gyms[id] : null;
  const [g, setG] = useState<Gym>(() => cur || { id: uid('g_'), u: 0, name: 'New preset', equipment: ['Yoga mat'], custom: [], dbFrom: 5, dbTo: 50, dbStep: 5, plates: [45, 25, 10, 5, 2.5], kbs: [], barLb: 45 });
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [aiMsg, setAiMsg] = useState<string | null>(null);
  const sel = [...g.equipment, ...g.custom];
  const toggle = (n: string, custom = false) => {
    if (custom) setG({ ...g, custom: g.custom.includes(n) ? g.custom.filter((x) => x !== n) : [...g.custom, n] });
    else setG({ ...g, equipment: g.equipment.includes(n) ? g.equipment.filter((x) => x !== n) : [...g.equipment, n] });
  };
  const save = () => { put('gyms', g); toast('Saved'); nav.back(); };
  const addCustom = async () => {
    const n = draft.trim(); if (!n || g.custom.includes(n)) return;
    setG({ ...g, custom: [...g.custom, n] }); setDraft('');
    if (hasKey() && db.settings.ai.swaps) {
      setAiMsg(`Asking Claude for ${n} exercises…`);
      try {
        const xs = await exercisesForEquipment(n);
        xs.forEach((x: any) => put('customEx', { id: uid('cx_'), u: 0, n: String(x.name), p: x.primary || [], s: x.secondary || [], eq: 'other', c: 'strength', i: String(x.how || ''), m: x.compound ? 'c' : 'i', needs: [n] }));
        setAiMsg(`Added ${xs.length} exercises that use ${n} to your library.`);
      } catch (e: any) { setAiMsg(e.message); }
    }
  };
  const plates = [55, 45, 35, 25, 15, 10, 5, 2.5, 1.25];
  const kbs = [9, 13, 18, 26, 35, 44, 53, 62, 70, 80];
  const qq = q.toLowerCase();
  return (
    <div className="screen fadein">
      <div className="between"><Back onClick={nav.back} /><button type="button" className="btn primary sm" onClick={save}>Save</button></div>
      <h1 className="h1">Gym equipment</h1>
      <label className="col"><span className="label">Preset name</span><input className="input" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></label>
      {db.settings.activeGymId !== g.id && cur && <button type="button" className="btn" onClick={() => setSettings({ activeGymId: g.id })}>Make this the active preset</button>}
      <section className="card col">
        <span className="b">Weights available</span>
        <div className="small muted">Dumbbells</div>
        <div className="between"><span className="small">Lightest</span><Stepper value={g.dbFrom || g.dbStep} step={g.dbStep || 5} min={g.dbStep || 2.5} max={Math.max(g.dbStep || 5, (g.dbTo || 50) - (g.dbStep || 5))} fmt={(v) => `${v} lb`} label="lightest dumbbell" onChange={(v) => setG({ ...g, dbFrom: v })} /></div>
        <div className="between"><span className="small">Heaviest</span><Stepper value={g.dbTo} step={g.dbStep || 5} min={0} max={200} fmt={(v) => (v ? `${v} lb` : 'none')} label="heaviest dumbbell" onChange={(v) => setG({ ...g, dbTo: v, dbFrom: v && g.dbFrom >= v ? Math.max(g.dbStep, v - g.dbStep) : g.dbFrom })} /></div>
        <div className="between"><span className="small">Goes up by</span><Seg value={g.dbStep || 5} options={[[2.5, '2.5'], [5, '5'], [10, '10 lb']]} onChange={(v) => setG({ ...g, dbStep: v, dbFrom: Math.max(v, Math.round((g.dbFrom || v) / v) * v), dbTo: g.dbTo ? Math.round(g.dbTo / v) * v : 0, dbMissing: [] })} /></div>
        {g.dbTo > 0 && (() => {
          const all: number[] = []; for (let x = g.dbFrom || g.dbStep; x <= g.dbTo + 1e-9; x += g.dbStep || 5) all.push(+x.toFixed(2));
          const miss = new Set(g.dbMissing || []);
          return <>
            <div className="chips">{all.map((x) => <button key={x} type="button" aria-pressed={!miss.has(x)} className={'chip' + (miss.has(x) ? '' : ' lime')} style={{ height: 32, padding: '0 10px', textDecoration: miss.has(x) ? 'line-through' : undefined }} onClick={() => setG({ ...g, dbMissing: miss.has(x) ? (g.dbMissing || []).filter((y) => y !== x) : [...(g.dbMissing || []), x] })}>{x}</button>)}</div>
            <div className="xs muted">{all.length - miss.size} pairs. Tap a weight your gym is missing to cross it off.</div>
          </>;
        })()}
        <div className="small muted">Plates (pairs, for barbell &amp; plate-loaded machines)</div>
        <div className="chips">{plates.map((p) => <button key={p} type="button" className={'chip' + (g.plates.includes(p) ? ' lime' : '')} onClick={() => setG({ ...g, plates: g.plates.includes(p) ? g.plates.filter((x) => x !== p) : [...g.plates, p].sort((a, b) => b - a) })}>{p} lb</button>)}</div>
        <div className="row"><span className="small muted grow">Barbell weight</span><Seg value={g.barLb} options={[[45, '45 lb'], [35, '35 lb'], [33, '15 kg'], [20, '20 lb']]} onChange={(v) => setG({ ...g, barLb: v })} /></div>
        <div className="small muted">Kettlebells</div>
        <div className="chips">{kbs.map((p) => <button key={p} type="button" className={'chip' + (g.kbs.includes(p) ? ' lime' : '')} onClick={() => setG({ ...g, kbs: g.kbs.includes(p) ? g.kbs.filter((x) => x !== p) : [...g.kbs, p].sort((a, b) => a - b) })}>{p} lb</button>)}</div>
        <div className="xs muted">Workouts only prescribe weights you can actually load.</div>
      </section>
      <label className="search"><I d={Icon.search} size={18} color="#9BA1AB" /><input placeholder="Filter equipment" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter equipment" /><span className="xs muted" style={{ whiteSpace: 'nowrap' }}>{sel.length} selected</span></label>
      {[...EQUIPMENT_GROUPS, ...(g.custom.length ? [['Added by you', g.custom] as [string, string[]]] : [])].map(([title, items]) => {
        const shown = items.filter((n) => !qq || n.toLowerCase().includes(qq));
        if (!shown.length) return null;
        const custom = title === 'Added by you';
        return <section key={title} className="col" style={{ gap: 8 }}>
          <div className="between"><span className="label">{title}</span><span className="xs muted">{items.filter((n) => sel.includes(n)).length} of {items.length}</span></div>
          <div className="chips">{shown.map((n) => { const on = sel.includes(n); return <button key={n} type="button" aria-pressed={on} className={'chip' + (on ? ' lime' : '')} onClick={() => toggle(n, custom)}>{on ? '✓ ' : ''}{n}</button>; })}</div>
        </section>;
      })}
      <EquipmentPictures items={sel} />
      <section className="card col" style={{ borderStyle: 'dashed' }}>
        <span className="b">Something not listed?</span>
        <div className="row"><input className="input" placeholder="e.g. Viking press handle" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} /><button type="button" className="btn white" onClick={addCustom}>Add</button></div>
        <div className="xs muted">{hasKey() ? 'Claude adds a few exercises for it to your library.' : 'Add your own exercises for it in the library, or add a Claude key to get suggestions.'}</div>
        {aiMsg && <div className="xs" style={{ color: C.lime }}>{aiMsg}</div>}
      </section>
      <button type="button" className="btn primary lg" onClick={save}>Save preset</button>
      {cur && list('gyms').length > 1 && <button type="button" className="btn danger" onClick={() => { remove('gyms', g.id); if (db.settings.activeGymId === g.id) setSettings({ activeGymId: list('gyms').find((x) => x.id !== g.id)!.id }); nav.back(); }}>Delete preset</button>}
    </div>
  );
}

// Pictures of the machines in a preset, so you can tell which one the app means.
const NO_PIC = new Set(['Yoga mat', 'Loop bands', 'Mini bands', 'Foam roller']);
function EquipmentPictures({ items }: { items: string[] }) {
  const [open, setOpen] = useState(false);
  const [pic, setPic] = useState<string | null>(null);
  const shown = items.filter((n) => !NO_PIC.has(n));
  if (!shown.length) return null;
  return (
    <section className="card col">
      <button type="button" className="between" aria-expanded={open} onClick={() => setOpen(!open)} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }}>
        <div><div className="b">Equipment pictures</div><div className="xs muted">Add a photo of each machine at your gym</div></div><span className="chev">{open ? '–' : '+'}</span>
      </button>
      {open && <div className="col" style={{ gap: 0 }}>{shown.map((n) => (
        <button key={n} type="button" className="listrow" onClick={() => setPic(n)}><Thumb k={eqKey(n)} kind="equipment" size={44} /><span className="grow">{n}</span><span className="chev">›</span></button>
      ))}</div>}
      {pic && <ImageSheet open onClose={() => setPic(null)} k={eqKey(pic)} name={pic} kind="equipment" />}
    </section>
  );
}

function VoicePicker() {
  const db = useDB();
  const [vs, setVs] = useState(englishVoices());
  useEffect(() => { const f = () => setVs(englishVoices()); try { speechSynthesis.addEventListener('voiceschanged', f); } catch {} const t = setTimeout(f, 500); return () => { clearTimeout(t); try { speechSynthesis.removeEventListener('voiceschanged', f); } catch {} }; }, []);
  const cur = bestVoice();
  const q = voiceQuality(cur);
  if (!vs.length) return <div className="listrow xs muted">No voices found on this device.</div>;
  return (
    <div className="listrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <div className="row"><select className="input" aria-label="Voice" value={db.settings.voiceName} onChange={(e) => setSettings({ voiceName: e.target.value })}>
        <option value="">Best available{cur ? ` (${cur.name})` : ''}</option>
        {vs.slice().sort((a, b) => a.name.localeCompare(b.name)).map((v) => <option key={v.name + v.lang} value={v.name}>{v.name} · {v.lang}</option>)}
      </select><button type="button" className="btn sm" onClick={() => { unlockAudio(); say('Next: pigeon pose, left side.', true); }}>Hear</button></div>
      {q !== 'natural' && <div className="xs" style={{ color: C.amber, lineHeight: 1.45 }}>For a more natural voice, download one on your iPhone: Settings → Accessibility → Spoken Content → Voices → English, then pick an Enhanced or Premium voice (Ava, Zoe or Evan). Forge picks it up next time it opens.</div>}
    </div>
  );
}
