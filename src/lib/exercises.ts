import raw from '../data/exercises.json';
import { getDB, list, Gym } from './store';

export type Ex = { id: string; n: string; lv: number; m: string; eq: string; p: string[]; s: string[]; c: string; f: string; i: string; custom?: boolean; needs?: string[]; img?: number };
const BASE: Ex[] = raw as any;

export const MUSCLES: { id: string; label: string; big: boolean }[] = [
  { id: 'chest', label: 'Chest', big: true }, { id: 'lats', label: 'Lats', big: true }, { id: 'middle back', label: 'Mid back', big: true },
  { id: 'shoulders', label: 'Shoulders', big: true }, { id: 'quadriceps', label: 'Quads', big: true }, { id: 'hamstrings', label: 'Hamstrings', big: true },
  { id: 'glutes', label: 'Glutes', big: true }, { id: 'biceps', label: 'Biceps', big: false }, { id: 'triceps', label: 'Triceps', big: false },
  { id: 'abdominals', label: 'Core', big: false }, { id: 'lower back', label: 'Low back', big: false }, { id: 'calves', label: 'Calves', big: false },
  { id: 'traps', label: 'Traps', big: false }, { id: 'forearms', label: 'Forearms', big: false }, { id: 'adductors', label: 'Adductors', big: false },
  { id: 'abductors', label: 'Abductors', big: false },
];
export const muscleLabel = (m: string) => MUSCLES.find((x) => x.id === m)?.label || m;
// Muscles people can pick as monthly focus, one per muscle, in head-to-toe order.
export const FOCUS_OPTIONS = ['Chest', 'Shoulders', 'Lats', 'Mid back', 'Traps', 'Biceps', 'Triceps', 'Forearms', 'Core', 'Low back', 'Glutes', 'Quads', 'Hamstrings', 'Adductors', 'Abductors', 'Calves'];
// Focus name → muscles. 'Back' and 'Arms' are kept so focus picked before muscles were split still works.
export const FOCUS_GROUPS: Record<string, string[]> = {
  ...Object.fromEntries(MUSCLES.map((m) => [m.label, [m.id]])),
  Back: ['lats', 'middle back'], Arms: ['biceps', 'triceps'],
};
export const LEGS = new Set(['quadriceps', 'hamstrings', 'glutes', 'lower back', 'adductors', 'abductors', 'calves']);

let cache: { v: any; all: Ex[]; byId: Map<string, Ex>; byName: Map<string, Ex> } | null = null;
function index() {
  const ce = getDB().customEx;
  if (cache && cache.v === ce) return cache;
  const custom: Ex[] = list('customEx').map((c) => ({ id: c.id, n: c.n, lv: 0, m: c.m || 'c', eq: c.eq, p: c.p, s: c.s, c: c.c || 'strength', f: '', i: c.i, custom: true, needs: c.needs }));
  const all = [...BASE, ...custom];
  cache = { v: ce, all, byId: new Map(all.map((e) => [e.id, e])), byName: new Map(all.map((e) => [e.n.toLowerCase(), e])) };
  return cache;
}
export const allExercises = () => index().all;
export const exById = (id: string) => index().byId.get(id);
export const exByName = (n: string) => index().byName.get(n.toLowerCase());
export const isCompound = (e?: Ex) => !!e && e.m === 'c';

// ---------- equipment ----------
export const EQUIPMENT_GROUPS: [string, string[]][] = [
  ['Free weights', ['Dumbbells', 'Adjustable dumbbells', 'Olympic barbell', 'Standard barbell', 'EZ curl bar', 'Trap / hex bar', 'Safety squat bar', 'Kettlebells', 'Weight plates', 'Fractional plates', 'Medicine ball', 'Slam ball', 'Sandbag']],
  ['Racks & benches', ['Power rack', 'Squat stand', 'Smith machine', 'Flat bench', 'Adjustable bench', 'Decline bench', 'Preacher bench', 'Dip station', 'Pull-up bar', 'Landmine', 'Back extension / GHD', 'Hip thrust bench']],
  ['Cables & machines', ['Cable stack (single)', 'Functional trainer (dual)', 'Lat pulldown', 'Seated cable row', 'Leg press', 'Hack squat', 'Leg extension', 'Seated leg curl', 'Lying leg curl', 'Standing leg curl', 'Chest press', 'Pec deck / rear delt', 'Shoulder press', 'Hip thrust machine', 'Hip abductor / adductor', 'Calf raise', 'Assisted pull-up / dip', 'Belt squat', 'T-bar row', 'Ab crunch machine', 'Biceps curl machine', 'Triceps machine']],
  ['Cardio', ['Treadmill', 'Upright bike', 'Spin bike', 'Recumbent bike', 'Rower', 'Elliptical', 'Stair climber', 'Air bike', 'Ski erg', 'Jump rope']],
  ['Bands & bodyweight', ['Loop bands', 'Mini bands', 'Tube bands + handles', 'Door anchor', 'Suspension trainer', 'Gymnastic rings', 'Parallettes', 'Ab wheel', 'Weight vest', 'Dip belt', 'Plyo box']],
  ['Mobility & balance', ['Yoga mat', 'Foam roller', 'Massage ball', 'Yoga blocks', 'Stretch strap', 'Stability ball', 'BOSU', 'Balance pad', 'Step platform', 'Sled']],
];
const BAR = ['Olympic barbell', 'Standard barbell'];
const DB_ = ['Dumbbells', 'Adjustable dumbbells'];
const BENCH = ['Flat bench', 'Adjustable bench', 'Decline bench', 'Hip thrust bench'];
const CABLE = ['Cable stack (single)', 'Functional trainer (dual)'];
const MACHINE_ANY = EQUIPMENT_GROUPS[2][1];

// Returns any-of groups: every group must have at least one item present.
export function requirements(e: Ex): string[][] {
  if (e.needs && e.needs.length) return [e.needs];
  const n = e.n.toLowerCase();
  const req: string[][] = [];
  const has = (...w: string[]) => w.some((x) => n.includes(x));
  switch (e.eq) {
    case 'dumbbell': req.push(DB_); break;
    case 'barbell': req.push(has('smith') ? ['Smith machine'] : BAR); break;
    case 'e-z curl bar': req.push(['EZ curl bar', ...BAR]); break;
    case 'kettlebells': req.push(['Kettlebells']); break;
    case 'bands': req.push(['Loop bands', 'Mini bands', 'Tube bands + handles']); break;
    case 'medicine ball': req.push(['Medicine ball', 'Slam ball']); break;
    case 'exercise ball': req.push(['Stability ball']); break;
    case 'foam roll': req.push(['Foam roller']); break;
    case 'cable':
      if (has('pulldown') && !has('straight-arm', 'incline pushdown')) req.push(['Lat pulldown', ...CABLE]);
      else if (has('seated cable row', 'seated one-arm cable')) req.push(['Seated cable row', ...CABLE]);
      else req.push(CABLE);
      break;
    case 'machine': {
      const map: [string[], string[]][] = [
        [['smith'], ['Smith machine']], [['leg press', 'calf press'], ['Leg press']], [['hack squat'], ['Hack squat']],
        [['leg extension'], ['Leg extension']], [['lying leg curl'], ['Lying leg curl']], [['seated leg curl'], ['Seated leg curl']],
        [['standing leg curl'], ['Standing leg curl']], [['calf'], ['Calf raise', 'Leg press', 'Smith machine']],
        [['butterfly', 'reverse machine flyes'], ['Pec deck / rear delt']], [['chest press', 'machine bench'], ['Chest press']],
        [['shoulder press', 'military press'], ['Shoulder press']], [['t-bar'], ['T-bar row']], [['thigh ab', 'thigh ad'], ['Hip abductor / adductor']],
        [['hip thrust'], ['Hip thrust machine', 'Hip thrust bench', ...BAR]], [['glute ham', 'reverse hyper'], ['Back extension / GHD']],
        [['ab crunch'], ['Ab crunch machine']], [['bicep curl', 'preacher curls'], ['Biceps curl machine']], [['triceps extension', 'dip machine'], ['Triceps machine', 'Assisted pull-up / dip']],
        [['shrug'], ['Calf raise', 'Smith machine', 'Leg press']], [['iso row', 'high row'], ['Seated cable row', 'T-bar row', 'Chest press']],
      ];
      const hit = map.find(([ws]) => has(...ws));
      req.push(hit ? hit[1] : MACHINE_ANY);
      break;
    }
    case 'other': {
      const map: [string[], string[]][] = [
        [['ab roller'], ['Ab wheel']], [['sled'], ['Sled']], [['box'], ['Plyo box', 'Step platform', ...BENCH]], [['rope jumping'], ['Jump rope']],
        [['ring'], ['Gymnastic rings']], [['suspended'], ['Suspension trainer', 'Gymnastic rings']], [['landmine'], ['Landmine']],
        [['trap bar'], ['Trap / hex bar']], [['rowing, stationary'], ['Rower']], [['elliptical'], ['Elliptical']], [['stairmaster', 'step mill'], ['Stair climber']],
        [['bicycling, stationary'], ['Upright bike', 'Spin bike', 'Recumbent bike', 'Air bike']], [['recumbent'], ['Recumbent bike']],
        [['treadmill'], ['Treadmill']], [['chin', 'pull-up', 'pullup', 'hang'], ['Pull-up bar', 'Gymnastic rings', 'Power rack']],
        [['dip'], ['Dip station', 'Gymnastic rings', 'Assisted pull-up / dip']], [['hyperextension'], ['Back extension / GHD']],
        [['inverted row'], ['Power rack', 'Smith machine', 'Suspension trainer', 'Gymnastic rings', 'Pull-up bar']],
        [['bench', 'chair'], BENCH], [['wall', 'stretch', 'lat', 'quad', 'hamstring', 'calf', 'chest', 'groin', 'tibialis', 'peroneal', 'neck', 'foot', 'shoulder'], []],
      ];
      const hit = map.find(([ws]) => has(...ws));
      if (!hit) req.push(['__special__']);
      else if (hit[1].length) req.push(hit[1]);
      break;
    }
  }
  if (e.eq === 'body only') {
    if (has('pullup', 'chin-up', 'pull-up') && !has('push')) req.push(['Pull-up bar', 'Gymnastic rings', 'Power rack']);
    if (has('dips - ') || n === 'dips - triceps version') req.push(['Dip station', 'Gymnastic rings', 'Assisted pull-up / dip']);
    if (has('bench dip', 'flat bench lying')) req.push([...BENCH]);
    if (has('hanging')) req.push(['Pull-up bar', 'Power rack']);
  }
  if ((e.eq === 'dumbbell' || e.eq === 'barbell' || e.eq === 'e-z curl bar') && e.c !== 'stretching') {
    if (has('incline') && !has('push-up', 'curls lying')) req.push(['Adjustable bench']);
    else if (has('decline')) req.push(['Decline bench', 'Adjustable bench']);
    else if (has('bench press', 'flyes', 'skullcrusher', 'lying triceps', 'pullover', 'over a bench', 'seated', 'tate press', 'chest-supported', 'hip thrust', 'step up', 'bulgarian')) req.push([...BENCH, 'Step platform', 'Plyo box']);
    if (has('preacher')) req.push(['Preacher bench', 'Adjustable bench']);
  }
  if (e.eq === 'barbell' && !has('smith') && has('squat', 'bench press', 'floor press', 'pin press', 'board press') && !has('to a bench', 'jump', 'kneeling', 'split', 'sissy', 'zercher')) {
    if (!has('floor')) req.push(['Power rack', 'Squat stand', 'Smith machine']);
  }
  return req;
}

export function gymHas(g: Gym, item: string) {
  return g.equipment.includes(item) || g.custom.includes(item);
}
export function available(e: Ex, g: Gym) {
  return requirements(e).every((group) => group.length === 0 || group.some((it) => gymHas(g, it)));
}
export const activeGym = (): Gym => {
  const db = getDB();
  return db.gyms[db.settings.activeGymId] && !db.gyms[db.settings.activeGymId].del ? db.gyms[db.settings.activeGymId] : list('gyms')[0];
};

// ---------- loadable weights (stored in lb) ----------
export function loadOptions(e: Ex | undefined, g: Gym): number[] | null {
  if (!e) return null;
  if (e.eq === 'dumbbell') {
    if (gymHas(g, 'Adjustable dumbbells') && !(g.dbTo > 0)) return range(5, 90, 2.5);
    if (g.dbTo > 0) { const miss = new Set(g.dbMissing || []); const r = range(g.dbFrom || g.dbStep, g.dbTo, g.dbStep || 5).filter((x) => !miss.has(x)); return r.length ? r : null; }
    return null;
  }
  if (e.eq === 'barbell' || e.eq === 'e-z curl bar') {
    const bar = e.eq === 'e-z curl bar' ? 25 : g.barLb || 45;
    const plates = g.plates.length ? g.plates : [45, 25, 10, 5, 2.5];
    const sums = new Set<number>([0]);
    // assume plenty of each plate size: reachable sums of pairs, up to 600 lb
    for (let i = 0; i < 6; i++) for (const s of Array.from(sums)) for (const p of plates) if (s + 2 * p <= 600) sums.add(+(s + 2 * p).toFixed(2));
    return Array.from(sums).map((s) => bar + s).sort((a, b) => a - b);
  }
  if (e.eq === 'kettlebells') return g.kbs.length ? g.kbs : [18, 26, 35, 44, 53, 62, 70];
  if (e.eq === 'machine' || e.eq === 'cable') return range(5, 400, 5);
  return null;
}
function range(a: number, b: number, s: number) { const o: number[] = []; for (let x = a; x <= b + 1e-9; x += s) o.push(+x.toFixed(2)); return o; }
export function roundTo(opts: number[] | null, w: number, dir: 'near' | 'down' | 'up' = 'near') {
  if (!opts || !opts.length) return Math.round(w);
  if (dir === 'down') { const c = opts.filter((x) => x <= w + 1e-9); return c.length ? c[c.length - 1] : opts[0]; }
  if (dir === 'up') { const c = opts.find((x) => x >= w - 1e-9); return c ?? opts[opts.length - 1]; }
  return opts.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
}
// Plates to put on each side of the bar for a total weight (lb), largest first.
export function platesPerSide(total: number | null | undefined, e: Ex | undefined, g: Gym): { per: number[]; bar: number; exact: boolean } | null {
  if (!e || !total || (e.eq !== 'barbell' && e.eq !== 'e-z curl bar')) return null;
  const bar = e.eq === 'e-z curl bar' ? 25 : g.barLb || 45;
  let side = (total - bar) / 2;
  if (side < -1e-9) return null;
  const plates = (g.plates.length ? g.plates : [45, 25, 10, 5, 2.5]).slice().sort((a, b) => b - a);
  const per: number[] = [];
  for (const p of plates) while (side >= p - 1e-9 && per.length < 20) { per.push(p); side = +(side - p).toFixed(3); }
  return { per, bar, exact: side < 0.01 };
}
export function nextUp(opts: number[] | null, w: number) {
  if (!opts) return w + 5;
  const c = opts.find((x) => x > w + 1e-9);
  return c ?? w;
}

export function searchExercises(q: string, opts: { group?: string; gym?: Gym | null; cats?: string[] } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const grp = opts.group && opts.group !== 'All' ? (FOCUS_GROUPS[opts.group] || [opts.group.toLowerCase()]) : null;
  return allExercises().filter((e) => {
    if (opts.cats && !opts.cats.includes(e.c)) return false;
    if (grp && !e.p.some((m) => grp.includes(m))) return false;
    if (opts.gym && !available(e, opts.gym)) return false;
    if (!words.length) return true;
    const hay = (e.n + ' ' + e.p.join(' ') + ' ' + e.eq).toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
