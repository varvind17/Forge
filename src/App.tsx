import React, { useEffect, useMemo, useState } from 'react';
import { NavCtx, Route } from './nav';
import { I, Icon, ToastHost, toast } from './components/ui';
import { useDB, onLocalChange } from './lib/store';
import { finishDropboxRedirect, syncNow, dropboxConnected, onHealthImport } from './lib/dropbox';
import { unlockAudio } from './lib/sound';
import { checkForUpdate, onUpdate, updatePending, reloadNow } from './lib/update';
import Home from './screens/Home';
import Train from './screens/Train';
import WorkoutScreen from './screens/Workout';
import Library, { ExerciseDetail, CustomExercise } from './screens/Library';
import Yoga, { YogaPlayer } from './screens/Yoga';
import Eat, { AddFood, EatTrends } from './screens/Eat';
import Body, { WeightScreen } from './screens/Body';
import RingsScreen from './screens/Rings';
import Settings, { Programs, DietSettings, GymEditor, GymList } from './screens/Settings';
import CardioScreen from './screens/Cardio';
import History, { WorkoutView } from './screens/History';
import Welcome from './screens/Welcome';
import ImportGravl from './screens/ImportGravl';
import Stats from './screens/Stats';
import Health from './screens/Health';

const SCREENS: Record<string, React.FC<any>> = {
  home: Home, train: Train, workout: WorkoutScreen, library: Library, exercise: ExerciseDetail, customExercise: CustomExercise,
  yoga: Yoga, yogaPlayer: YogaPlayer, eat: Eat, addFood: AddFood, eatTrends: EatTrends, body: (p: any) => <Stats tab="body" {...p} />, strain: Body, weight: WeightScreen, stats: Stats, health: Health,
  rings: RingsScreen, settings: Settings, programs: Programs, diet: DietSettings, gym: GymEditor, gyms: GymList, cardio: CardioScreen,
  history: History, workoutView: WorkoutView, welcome: Welcome, importGravl: ImportGravl,
};
const TABS: [string, string, React.ReactNode][] = [['home', 'Home', Icon.home], ['train', 'Train', Icon.train], ['yoga', 'Yoga', Icon.yoga], ['eat', 'Eat', Icon.eat], ['stats', 'Stats', Icon.body]];
const TAB_OF: Record<string, string> = { home: 'home', rings: 'home', settings: 'home', programs: 'home', diet: 'home', importGravl: 'home', gym: 'train', gyms: 'train', train: 'train', workout: 'train', library: 'train', exercise: 'train', customExercise: 'train', cardio: 'train', history: 'train', workoutView: 'train', yoga: 'yoga', yogaPlayer: 'yoga', eat: 'eat', addFood: 'eat', eatTrends: 'eat', body: 'stats', strain: 'stats', weight: 'stats', stats: 'stats', health: 'stats' };
const NO_TABBAR = new Set(['workout', 'yogaPlayer', 'welcome']);
// Screens where an automatic reload would interrupt you.
const BUSY = new Set(['workout', 'yogaPlayer', 'cardio']);
const screenRef = { current: 'home' };
const cardioLive = () => { try { const v = localStorage.getItem('forge.cardio'); return !!v && v !== 'null'; } catch { return false; } };
const isBusy = () => BUSY.has(screenRef.current) || cardioLive();

export default function App() {
  const db = useDB();
  const [stack, setStack] = useState<Route[]>(() => [{ name: db.settings.u === 0 ? 'welcome' : 'home' }]);
  const current = stack[stack.length - 1];
  screenRef.current = current.name;
  const [, bumpUp] = useState(0);
  useEffect(() => onUpdate(() => bumpUp((x) => x + 1)), []);
  // A new version arrived mid-workout: load it as soon as you leave the workout (or run, or flow).
  useEffect(() => { if (updatePending() && !isBusy()) reloadNow(); }, [current.name]);

  useEffect(() => {
    const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock); };
    window.addEventListener('pointerdown', unlock);
    finishDropboxRedirect().then((ok) => { if (ok) { toast('Dropbox connected'); syncNow(); } }).catch((e) => toast(e.message));
    // Sync when the app opens, whenever it comes back to the screen, and shortly after changes.
    // iOS home-screen apps don't always fire the same event on resume, so listen to several (at most one sync per 20 s on open).
    let lastOpen = 0;
    const onOpen = () => {
      checkForUpdate(isBusy);
      if (!dropboxConnected() || Date.now() - lastOpen < 20000) return; lastOpen = Date.now(); syncNow();
    };
    const upT = setInterval(() => checkForUpdate(isBusy), 30 * 60000);
    onOpen();
    let t: any;
    const off = onLocalChange(() => { clearTimeout(t); t = setTimeout(() => syncNow(), 8000); });
    const vis = () => { if (document.visibilityState === 'hidden') { clearTimeout(t); syncNow(); } else onOpen(); };
    const show = (e: PageTransitionEvent) => { if (e.persisted) onOpen(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pageshow', show);
    window.addEventListener('focus', onOpen);
    window.addEventListener('online', onOpen);
    const offHealth = onHealthImport((r) => toast(`Apple Health updated: ${r.days} days${r.workouts ? `, ${r.workouts} workouts` : ''}`));
    return () => { clearInterval(upT); off(); offHealth(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pageshow', show); window.removeEventListener('focus', onOpen); window.removeEventListener('online', onOpen); };
  }, []);

  const nav = useMemo(() => ({
    current,
    go: (name: string, props?: any) => { setStack((s) => [...s, { name, props }]); window.scrollTo(0, 0); },
    back: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : [{ name: 'home' }])),
    tab: (name: string) => { setStack([{ name }]); window.scrollTo(0, 0); },
    replace: (name: string, props?: any) => { setStack((s) => [...s.slice(0, -1), { name, props }]); window.scrollTo(0, 0); },
  }), [current]);

  const Screen = SCREENS[current.name] || Home;
  const tab = TAB_OF[current.name] || 'home';
  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
        <Screen key={stack.length + current.name} {...(current.props || {})} />
        {!NO_TABBAR.has(current.name) && (
          <nav className="tabbar" aria-label="Main">
            <div className="inner">
              {TABS.map(([id, label, ic]) => (
                <button key={id} type="button" className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => nav.tab(id)}>
                  <I d={ic} size={24} />{label}
                </button>
              ))}
            </div>
          </nav>
        )}
        {updatePending() && (
          <button type="button" className="updatebar" onClick={reloadNow}>New version of Forge ready · <b>Reload</b><span className="xs muted"> (your workout is saved)</span></button>
        )}
        <ToastHost />
      </div>
    </NavCtx.Provider>
  );
}
