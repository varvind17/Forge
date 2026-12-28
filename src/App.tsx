import React, { useEffect, useMemo, useState } from 'react';
import { NavCtx, Route } from './nav';
import { I, Icon, ToastHost, toast } from './components/ui';
import { useDB, onLocalChange } from './lib/store';
import { finishDropboxRedirect, syncNow, dropboxConnected } from './lib/dropbox';
import { unlockAudio } from './lib/sound';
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

const SCREENS: Record<string, React.FC<any>> = {
  home: Home, train: Train, workout: WorkoutScreen, library: Library, exercise: ExerciseDetail, customExercise: CustomExercise,
  yoga: Yoga, yogaPlayer: YogaPlayer, eat: Eat, addFood: AddFood, eatTrends: EatTrends, body: Body, weight: WeightScreen,
  rings: RingsScreen, settings: Settings, programs: Programs, diet: DietSettings, gym: GymEditor, gyms: GymList, cardio: CardioScreen,
  history: History, workoutView: WorkoutView, welcome: Welcome, importGravl: ImportGravl,
};
const TABS: [string, string, React.ReactNode][] = [['home', 'Home', Icon.home], ['train', 'Train', Icon.train], ['yoga', 'Yoga', Icon.yoga], ['eat', 'Eat', Icon.eat], ['body', 'Body', Icon.body]];
const TAB_OF: Record<string, string> = { home: 'home', rings: 'home', settings: 'home', programs: 'home', diet: 'home', importGravl: 'home', gym: 'train', gyms: 'train', train: 'train', workout: 'train', library: 'train', exercise: 'train', customExercise: 'train', cardio: 'train', history: 'train', workoutView: 'train', yoga: 'yoga', yogaPlayer: 'yoga', eat: 'eat', addFood: 'eat', eatTrends: 'eat', body: 'body', weight: 'body' };
const NO_TABBAR = new Set(['workout', 'yogaPlayer', 'welcome']);

export default function App() {
  const db = useDB();
  const [stack, setStack] = useState<Route[]>(() => [{ name: db.settings.u === 0 ? 'welcome' : 'home' }]);
  const current = stack[stack.length - 1];

  useEffect(() => {
    const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock); };
    window.addEventListener('pointerdown', unlock);
    finishDropboxRedirect().then((ok) => { if (ok) { toast('Dropbox connected'); syncNow(); } }).catch((e) => toast(e.message));
    if (dropboxConnected()) syncNow();
    let t: any;
    const off = onLocalChange(() => { clearTimeout(t); t = setTimeout(() => syncNow(), 8000); });
    const vis = () => { if (document.visibilityState === 'hidden') syncNow(); else if (dropboxConnected()) syncNow(); };
    document.addEventListener('visibilitychange', vis);
    return () => { off(); document.removeEventListener('visibilitychange', vis); };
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
        <ToastHost />
      </div>
    </NavCtx.Provider>
  );
}
