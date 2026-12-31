# Forge — lift, cardio, yoga, food, body

**Open the app:** https://varvind17.github.io/Forge/ (on iPhone: open in Safari → Share → Add to Home Screen)

A phone-first web app (PWA) that installs to your iPhone home screen, works offline, keeps data on the phone, and syncs to Dropbox.

## What's in it

- **Home**: Train / Cardio / Diet rings, morning weigh-in, strain alert with a yoga swap, and an "Up next" queue you can stack, plus a time picker (20–90 min).
- **Train**:
  - Five programs: Adaptive Full Body, StrongLifts 5×5, Push/Pull/Legs, Upper/Lower (PHUL) and 5/3/1 Boring But Big.
  - Gym presets with editable equipment and loadable weights: dumbbell range and step (2.5 / 5 / 10 lb) with any missing pairs crossed off, plates, kettlebells, and photos of your machines.
  - Monthly focus muscles and levels (Novice → Intermediate → Advanced).
  - Exercise thumbnails in the workout preview, the logger and past workouts; How to shows start and finish photos. Exercises without their own photo borrow the closest built-in one.
  - Workout logger:
    - warm-up sets: a ramp before the first lift and one lighter set before every other exercise
    - after each set, an optional Easy / Medium / Hard rating that re-aims the remaining sets; after an exercise's last set, an overall Easy / Medium / Hard rating and a "Next time" preview (the finish screen lists next time for every exercise)
    - lower the weight (or do fewer reps) and it's saved: the new weight carries to the remaining sets, and the next session starts from what you actually did
    - rest countdown (±15 s, skip) with soft ticks in the last 5 s, a chime and a spoken "Go, set 3", plus a workout count-up timer
    - plates to load on each side of the bar for barbell lifts
    - %1RM on each set, PR badges, how-tos, history
    - swap to a similar exercise
    - add exercises by typing or speaking ("add 3 sets of face pulls")
- **Exercise library**: 955 exercises with written how-tos and start/end photos for most, plus any you add yourself. Any exercise, stretch or machine can take your own picture: Find image (Google Images), then paste or choose the screenshot.
- **Cardio**: on the Aerobic base plan, each cardio day offers about 10 sessions to pick from (Zone 2, incline walk, machine mix, strides, long Zone 2, Norwegian 4×4, incline intervals, threshold, short and recovery), with one suggested from what the week still needs. A progress chart shows weekly Zone 2 minutes against the growing target and the weekly hard session; run plans show week-by-week progress. **Done it elsewhere?** Mark today done, or log an activity from Apple Fitness or anywhere else (cardio or yoga, minutes, effort, date). Plans: Aerobic base (Zone 2 + weekly 4×4), Couch to 5K, 5K → 10K, 10K → Half, Half → Marathon, Increase VO₂ max or Fat loss. Guided sessions call out each run/walk/interval segment; a week repeats if a session was too much or after a 9-day gap. Runs count toward leg strain, and marathon peak weeks trim a leg set on lift days. **Review a workout screenshot**: add an Apple Fitness summary (plus its heart-rate page) or a treadmill screen; Claude reads time, distance, pace, heart rate and calories, saves them to the session, and says whether you could have done more, got it about right, or pushed too hard, and whether you're on track for the week.
- **Yoga & mobility**: mark today done or log your own session (Apple Fitness+, a class); guided flows with 30–45 s holds (optional second round of long stretches), spoken pose names, +15 s, a recovery suggestion when strain is high, and monthly mobility and balance tests.
- **Eat**:
  - Macro rings and calories.
  - Several ways to log food: built-in foods (filtered to your diet type), your own foods, packaged-food search and barcode scan (Open Food Facts), and Claude estimates from a text description or a photo.
  - Meal ideas for your diet type.
  - Week, month and 3-month trends.
- **Body**: strain per muscle, weekly sets compared with your target, strength change per muscle, and a weight trend with cut/maintain/bulk phases.
- **Settings**: Claude API key and model, Dropbox sync, timers and sounds, diet type, goal and protein per kg, units, and import/export. **App version** shows the build; the home-screen app updates itself when it comes back to the screen (if you're mid-workout, run or flow, it waits and shows a Reload button).

## 1. Host it (pick one)

It's a static site: the files in `dist/` (or `forge-app-site.zip`). It needs **https**.

- **Netlify Drop (fastest)**: go to app.netlify.com/drop, sign in, and drag the unzipped site folder onto the page. You get an `https://….netlify.app` address.
- **Cloudflare Pages**: Workers & Pages → Create → Pages → Upload assets → upload the site folder.
- **GitHub Pages**: make a repo, put the site files at its root (or build with `npm run build` from the source), then turn on Settings → Pages → Deploy from branch.

## 2. Install on iPhone

Open the address in **Safari** → Share → **Add to Home Screen**. It opens full screen and works offline after the first load.

## 3. Claude API key (optional, for AI features)

1. Create a key at console.anthropic.com.
2. In Forge, go to Settings → Claude AI, paste the key, then tap **Save & test**.

The key stays on that device. It is never synced, and it is sent only to Anthropic's API.

## 4. Dropbox sync (one-time setup)

1. Go to dropbox.com/developers/apps → **Create app** → **Scoped access** → **App folder** → name it (e.g. `forge-sync`).
2. On the **Permissions** tab, tick `files.content.read` and `files.content.write`, then **Submit**.
3. On the **Settings** tab, under OAuth 2 → Redirect URIs, add your app's exact address (Forge shows it under Settings → Dropbox sync, e.g. `https://your-site.netlify.app/`).
4. Copy the **App key**. In Forge, go to Settings → Dropbox sync, paste the key, then tap **Connect** and allow access.

How sync works:

- Forge keeps `/Apps/<your app>/forge-data.json` in Dropbox, plus a daily copy in `/backups`.
- It syncs when the app opens, when it goes to the background, and a few seconds after changes.
- Each device merges record by record, and the newest edit wins.

## Develop

```
npm install
npm run dev      # local dev server
npm run build    # outputs dist/
```

The code lives in `src/`:

- `lib/`: data store and merge, programs, analytics, nutrition, Claude and Dropbox clients, sounds
- `screens/`: one file per screen
- `data/`: exercises, foods and yoga flows

## Notes and sources

- **Exercise library**: based on free-exercise-db (public domain, see `src/data/EXERCISES_LICENSE.txt`), plus exercises and yoga poses written for this app.
- **Food values**: built-in values are approximate. Packaged foods come from Open Food Facts.
- **Strain**:
  - Each completed set credits its main muscle 1.0 and helper muscles 0.5.
  - That load decays with a 48 h half-life (72 h for legs and low back).
  - Strain is the remaining load as a share of 60% of the muscle's weekly set target. The target scales with level and is 40% higher for focus muscles.
- **Estimated 1RM**: Epley formula, using sets of 12 reps or fewer.
- **Weight trend**: a smoothed (EMA) average of about 10 days. The phase comes from the 14-day rate: below −0.25% of body weight per week is a cut, above +0.25% is a bulk.
- **Calories**:
  - Maintenance starts from Mifflin-St Jeor (if height, age and sex are set) or 15 kcal/lb.
  - It then adapts from 14+ days of logs and your weight trend.
  - Cut and bulk rates are set as a percentage of body weight per week.
- **Timers & sound**: sounds use the iPhone's ambient audio session, so they play over music without pausing it, but stay silent while the silent switch is on. Voice cues use the phone's installed voices; Enhanced/Premium voices (Settings → Accessibility → Spoken Content → Voices) sound far more natural. Phones pause web apps in the background, so keep Forge on screen during timers; the screen stays awake while a timer runs.
- **Run plans** are time-based (minutes and effort, no GPS): Couch to 5K follows the NHS run/walk structure; the 10K, half and marathon plans keep ~80% of time easy with one quality session and a long run (capped at 3 h); VO₂ max uses Norwegian 4×4 intervals.
- **Pictures you add** are shrunk to a small JPEG, stored on the device and synced as separate files in the Dropbox app folder's `/images`.
