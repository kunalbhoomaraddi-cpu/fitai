# Changelog

What was built, in the order it was built. Live app: https://fitai-app-pink.vercel.app

## Release 2.0: complete (11 Dec 2026)

FitAI is finished. This is the final release; the code is frozen and the app is in everyday use.

- **Last full check:** backend tests on SQLite and PostgreSQL, frontend type check, lint, unit tests and build, every browser suite, dependency audits, and the live site's API and pages at phone size.
- **Sealed:** version 2.0.0 in the app and API; routine Dependabot update pull requests switched off (security updates are separate and unaffected); README states the project is complete.
- **Docs:** README badges show the real versions (FastAPI 0.165, TypeScript 5.9) and name the demo button as it appears (*Try the demo*); the project documentation's to-do list became an honest list of known limits, and its timeline runs to this release.

## 7 Dec 2026: every feature checked on a phone; pounds in server-written text

- **Phone check of every feature:** all 30 browser suites re-run on an iPhone-sized touch screen, plus each main flow tapped through on the live site at phone size (demo, food log, describe a meal, coach, workout, meal plans, week plan, weigh-in, water, fasting, check-in, timer, settings). Everything works.
- **Fix:** with imperial units, a few sentences the server writes still said kg: the weight-trend and goal insights on Progress, the rule-based progress summary, the check-in's weight wins and pace warning, and the *First Kilogram* milestone. They now use pounds for imperial users, and the AI is told to do the same in its check-ins and progress analysis. The calorie calculator's explanation gives both (0.25–0.5 kg, 0.5–1 lb a week).
- Tests: 299 backend (3 new).

## 7 Dec 2026: phone screen fixes

From a screen-by-screen visual check at phone size:

- **Workout in progress:** each exercise's buttons (Demo, Warm-up, Note, Superset, Swap) now sit side by side on their own row instead of stacking one per line beside an empty circle, so each exercise takes about half the height.
- **Menu:** the last row (your name and log out) no longer starts cut off on a phone; the drawer's coach card is left out on phones (Coach is already in the list).
- **Progress report:** tables fit the screen instead of hiding their right-hand columns (Target, Records, Highest), and the top bar is solid so the report doesn't show through it.
- **Coach:** the header no longer shows a cut-off subtitle on phones; the disclaimer under the chat box loses a stray icon.
- **Dashboard:** the Weekly activity chart's numbers are no longer clipped at the left edge.
- **Weight history:** shows the latest 8 weigh-ins with *Show all*, instead of a small box that scrolled on its own inside the page.
- **Food log:** an empty meal's *Add food* prompt is easier to see and tap.
- **Buddies:** "1 workout", not "1 workouts" (and the same for sets and minutes).

## 4 Dec 2026: full audit and tidy-up

- **Full audit:** every automated test, every browser suite (desktop and phone), a phone layout audit of 76 page states, and a live check of every API route and page on the production site. Everything passed; see the audit report.
- Meal photos now record the vision model that read them (it showed Groq's chat model before).
- README describes the AI setup as it now runs: Gemini, with Groq taking over automatically.
- Dependency updates (from Dependabot, tested here): httpx 0.29.0, pytest 9.2.0, vite 8.4.1, typescript-eslint 8.74.0, postcss 8.5.34, autoprefixer 10.7.1, @types/node 22.20.7. No known vulnerabilities in either side.

## 4 Dec 2026: the AI switches to Groq when Gemini refuses

- **Found on the live app:** Gemini had started refusing every request from the API server ("User location is not supported for the API use"). Google blocks some cloud server addresses, including Render's Singapore region. The coach, AI meal plans, workout notes and the dashboard tip quietly fell back to the built-in rules, and meal photos failed.
- **Fix:** FitAI now tries each AI service in turn: Gemini first, then Groq (free), and the built-in rules only if neither answers. This covers the coach chat, meal plans, workout notes, check-in summaries, the dashboard tip, describing a meal in words, and meal photos (Groq's vision model reads them). Each answer still records which service wrote it.
- Choosing the built-in rules on purpose still works. Groq's error messages now include Groq's reason, and when every service fails the coach's note lists each one's reason.
- Groq's default model is now `openai/gpt-oss-120b`: new free Groq accounts can't use the old default (`llama-3.3-70b-versatile`). Its thinking is kept short so answers always fit.
- Tests: 296 backend (8 new). Deployment guide: what to do if the coach stops working.

## 4 Dec 2026: interval timer with spoken cues (Batch C)

- **Interval timer** (Workouts, or the menu): Tabata, HIIT 40/20, EMOM 12, a 3-set circuit, a morning yoga flow and a cool-down stretch, plus your own timers (work, rest, rounds, sets, rest between sets, get-ready time, and moves or poses one per line). Your timers are kept on your device.
- **Spoken cues** using the phone's own voice, free and offline: *Get ready, first: squat jumps*, each move or pose as it starts, *Rest, next: push-ups*, *Halfway*, *Ten seconds*, *Last round* and *Done*. Beeps count down the last 3 seconds, the phone vibrates at each change, and voice and beeps can each be turned off.
- Big countdown ring (lime for work, blue for rest), pause, skip, back and stop. The screen stays on, the time is kept against the clock so it stays right if the phone slows the page, and it catches up if the phone locks. On small phones the controls always fit on screen.
- **Save to my workouts** when you finish (a minute or more): it counts in your history, streak, weekly totals and buddy challenges.
- Tests: 288 backend (2 new) and 86 frontend (8 new), plus a new phone browser test at five screen sizes.

## 4 Dec 2026: training blocks with deload weeks (Batch C)

- **Training blocks** (Workouts, My plan): run your plan for 4, 6 or 8 weeks, starting today or next Monday. Week 1 is for finding your weights, middle weeks build, the week before a deload is a push week, and the last week (plus week 4 of an 8-week block) is a deload. A bar shows where you are and when the next deload starts.
- **Deload weeks:** workouts started from the plan have about half the sets at your usual weights, with a *Deload week* note and *2 of 4 sets* on each exercise. Targets don't add weight that week, and next week's targets carry on from before the deload, so the lighter week never sets you back.
- When a block ends, start the next one on the same plan with one tap. Routines and quick workouts are never changed by a block.
- The demo account is in week 2 of a 6-week block.
- Tests: 286 backend (6 new) and 78 frontend (4 new), plus a new phone browser test.

## 4 Dec 2026: week meal plans with meal prep (Batch C)

- **Whole week** (Meal plan): one tap makes seven days of meals, each fitted to that day's own calorie and macro targets, so training and rest days can differ. Day tabs show each day's meals, and each meal can still be swapped, regenerated or marked as eaten.
- **Two styles:** *Variety* never serves the same lunch or dinner two days running. *Meal prep* uses one lunch and one dinner for days 1-3 and another pair for days 4-7, so you cook twice.
- **Meal prep guide:** what to cook ahead for each batch and how much (dal, chole, rajma, sambar, chopped vegetables, roti dough and more), which days it covers, and what to make fresh each day. Food-safety notes follow common guidance: cool within an hour, keep closed in the fridge and eat within 3 to 4 days; rice is cooked fresh.
- **Week grocery list:** one list for all seven days, with the same copy, share and tick-off as the day list.
- If a day falls short of your protein target (common on vegan weeks), that day says so and suggests a higher-protein swap.
- Eight new vegetarian lunches and dinners, so a vegetarian week has enough different dishes.
- The day planner now lands within about 3% of the calorie target for every diet (vegan days could be up to 20% over before).
- Tests: 280 backend (7 new) and 74 frontend (3 new), plus a new phone browser test.

## 3 Dec 2026: patterns and buddy challenges (Batch B)

- **Your patterns** (Progress): side-by-side comparisons from your own logs over 4, 8 or 12 weeks, each shown only when both sides have enough days: protein on workout vs rest days, weekend vs weekday calories, calories in weeks your weight went down vs other weeks, your most-missed planned training day, workout size after 7+ hours of sleep (if you track sleep), and how much protein comes at breakfast. Each says *Worth a look*, *Good to know* or *Going well*, with a short tip where it helps. Patterns describe what happened together, not causes. Nothing comes from the AI.
- **Buddy challenges** (Buddies): start a 1, 2 or 4 week challenge on workouts, sets (warm-ups don't count) or minutes, from today or next Monday. All your buddies can see and join it; the board ranks everyone, and a finished challenge names the winner for two weeks. Up to 3 at once; the person who started it can end it.
- **Weekly leaderboard** (Buddies): you and your buddies, ranked by workouts since Monday with sets breaking ties.
- Privacy stays the same: only workout numbers are compared, never food or weight. With *Share my workouts* off, your total shows as *Not sharing* and you leave the leaderboard. The privacy policy and *What buddies see* now say this.
- The demo shows a sample challenge and leaderboard with the made-up buddy Priya.
- Tests: 273 backend (12 new) and 71 frontend (6 new), plus a new phone browser test with two real accounts.

## 3 Dec 2026: your own targets, repeat foods, better set logging and a printable report (Batch A)

Four more features other apps charge for (Cronometer Gold, MyFitnessPal Premium, Hevy Pro), free in FitAI.

- **Your own targets** (Settings, Calorie and macro targets): set protein, carbs and fat in grams; calories follow. FitAI won't set targets under 1,200 kcal a day. **Fewer carbs on rest days** (15–35%) moves carbs to training days so the weekly total stays the same; training days are your plan's days plus any day you finish a workout. The food log shows *Training day* or *Rest day*. Travel and festival breaks still mean maintenance. (Net carbs will come with fibre data in Group 3.)
- **Repeat foods** (Food log): open any logged food and choose *Repeat* on the days you want. It's added once a day, catching up to 14 days if you didn't open the app; a deleted day isn't added back. Pause, change days or stop under *Repeat foods*.
- **Better set logging** (Workouts): tap a set number to mark it warm-up (W), drop set (D) or to failure (F); warm-ups don't count towards records, muscle sets or volume. Switch on *Rate how hard each set felt* to log RPE 6–10 after each set. Add a note per exercise; next time it shows as *Last time's note*. Link an exercise to the next as a **superset**: ticking a set takes you to its partner with no rest, and the rest timer starts after the pair. Routines can save supersets too.
- **Printable report** (Progress, *Report (PDF)*): the last 4, 8 or 12 weeks on one page: weight with weekly averages, food averages against targets, workouts and lift progress, body and health measures, water and fasting. *Save as PDF* prints it on white paper with no app menus.
- Fixed while testing: opening the food log loads today and yesterday at once, and both tried to add the day's repeat foods; the second now backs off instead of failing.
- Tests: 273 backend (11 new) and 65 frontend (5 new), plus a new phone browser test for all four features.

## 3 Dec 2026: muscle map, routines and long-term progress (Group 2)

Three features that other fitness apps keep for paying members, free in FitAI.

- **Muscle map** (Workouts, Progress tab): a front and back figure coloured by sets per muscle over the last 7 days, against a weekly target for your experience (10–20 sets for intermediates), with a list you can read at a glance on a phone. A Recovery view shows which muscles are still recovering and when they'll be ready (about 3 days for big muscles and 2 for small ones after a proper session). Each logged set counts once for the main muscle and half for helpers.
- **Routines and your own exercises** (Workouts, Routines tab): build workouts from the 65-exercise library and your own exercises (logged by weight and reps, reps only, or time), with sets, reps and rest for each. Start one any day; its sets feed your lift charts, records and muscle map like any other workout. Any finished workout can be saved as a routine from its summary or from history. Deleting your own exercise never removes it from past workouts.
- **Long-term charts**: weight from 1 month to all time, lifts from 3 months to all time, and a new *Training over time* chart (workouts, sets or weight moved per week, up to 2 years). Long ranges show the year on the axis.
- **Health measures** (Progress): track resting heart rate, sleep, steps, body fat, blood sugar, blood pressure, energy or anything you name. Each has its own chart with 1M–All ranges, lowest/average/highest, and a 30-day change that says whether it's moving the right way. Obvious typos (a heart rate of 650) are refused.
- The demo account includes a sample routine, a custom exercise and two tracked measures. Data export and account deletion cover all of it, and the privacy policy lists health measures.
- Tests: 273 backend (17 new) and 60 frontend (7 new); a new phone browser test covers each feature end to end.

## 3 Dec 2026: full check, phone polish

A from-scratch test of the whole app, live and locally, at phone widths of 320, 360 and 390 px and on desktop.

- Fixed: on the smallest phones (320 px) the Weekly challenges card on the dashboard was wider than the screen and its right edge was cut off. Every stacked grid now keeps to the screen width.
- Fixed: tapping "End fast" by mistake right after starting left a 0-minute fast in the history. Ending within 5 minutes now cancels it.
- Pop-up sheets are easier to use with a keyboard or screen reader: each has a name, keeps focus inside while open, and returns focus where you were when it closes. With two sheets open, Escape closes only the top one.
- Bigger tap targets on phones: the install banner's "Not now", the logo, the Privacy and Terms links, and small option pickers such as "Meals 3/4/5".
- The API now sends basic security headers (no MIME sniffing, no framing, strict HTTPS).
- Updated a development-only package (cross-spawn) flagged by npm audit.

## 27 Nov 2026: free extras that other apps charge for

- **Warm-up and plate calculator.** In a workout, *Warm-up* on any loaded lift: type the working weight and get ramp-up sets (empty bar, then about 50%, 70% and 85%, fewer for light loads), the plates for each side of a 20, 15 or 10 kg bar (45/35/15 lb in pounds), and a picture of the loaded bar in competition colours. Dumbbell lifts get warm-ups per hand.
- **Fill your protein gap.** On today's Food log: the protein still to eat and three ways to cover it from everyday foods (curd, paneer, eggs, dal, sprouts, chicken, whey and more), in servings people use ("2 katoris curd"), within the calories left and the person's diet and allergies. One tap logs it. No AI. `GET /api/nutrition/gap`.
- **Intermittent fasting timer.** *Fasting* on the Food log: 12 to 23-hour goals (16:8 and friends), "I started earlier", a live ring, a buzz at the goal on phones that support it, end, edit or delete fasts, and 30-day stats. A dashboard card appears only for people who fast, and the Food log reminds you while a fast is going. A short note says who shouldn't fast. New table `fasts`, `/api/fasting`.
- **Grocery list from the meal plan.** *Grocery list* on the Meal plan: what to buy for 1 day, 3 days or a week, in raw shop amounts (cooked rice to raw rice, roti to atta, cooked chicken to raw), eggs and fruit in pieces, grouped by aisle and rounded up. Tick things off in the shop (remembered on the phone), then share the rest on WhatsApp or copy it. AI-written plans are matched by name. `GET /api/diet/plans/{id}/grocery`.
- **Extra ghee or oil.** After *Snap a meal* or *Say it*: "Anything extra on top?" (ghee, oil or butter; 1 tsp to 1 tbsp), logged as its own entry. Photo apps most often miss fat, and dish values already include normal cooking oil, so this asks only about what's added.
- The food review list has bigger buttons and boxes on phones.
- Privacy policy: lists fasts among what you log.

## 27 Nov 2026: mobile first

Every page and dialog was checked at 320, 360 and 390 px wide with touch emulation, then fixed:

- **No more zooming on iPhone.** Every text box, picker and set cell uses 16 px text on phones (iOS zooms the page into anything smaller). Number fields open the number keypad.
- **Bigger tap targets.** On phones, buttons, icon buttons, chips, segmented pickers, the menu and close buttons, set ticks and weight/reps boxes, food-entry actions and the meal plan's food swaps are 40–44 px; desktop keeps the compact sizes.
- **Notch and home indicator.** The header, menus, sign-in and onboarding screens leave room for the notch in the installed app; sheets keep their buttons above the home indicator. Light mode uses dark status-bar text on iPhone.
- **Coach chat fits the screen.** It fills exactly the visible space; with the keyboard up the bottom bar hides and the message box stays above the keyboard. On touch keyboards Return adds a line and the arrow sends.
- **Controls that needed a mouse now work on touch:** deleting a weigh-in (it was invisible on phones), deleting a past conversation, and food-entry edit/delete on tablets.
- **Rest timer** keeps time against the clock (phones slow timers when you switch apps), buzzes when rest ends on phones that support it, has 44 px Pause / +15s / Skip buttons, and sticks just below the header whatever its height.
- **Layout:** the meal plan shows today's meals before its settings once a plan exists; Settings has a Save bar that stays above the bottom bar; food names wrap instead of being cut off; milestone descriptions show in full; dashboard stat targets wrap as one piece; the notification panel fits a 320 px screen; the phone menu and coach history are proper dialogs that close with Escape.
- Food-log entries added with *Say it* are labelled *Described* (they showed as *Custom*).

## 27 Nov 2026: workout buddies and light mode (v2 batch 4)

- **Workout buddies.** Pair with up to 5 friends by invite code (*Workout buddies* in the menu; share a link like `/buddies?code=K7QM-2XRP`, and the code survives signing in). Each of you sees the other's workout days this week (Monday to Sunday on their own clock), how many workouts their plan has, their streak and when they last trained: never food, weight, measurements, photos, email or coach chats. *Share my workouts* off hides even that. Nudge a buddy once a day; nudges show on their dashboard and in the bell. Either person can end the pairing; deleting an account removes its pairings and nudges, and *Export my data* lists your buddies. The demo shows a sample buddy instead of pairing with real people. New tables `buddy_links` and `buddy_nudges`, new columns `users.buddy_code` and `users.buddy_sharing` (added automatically), `/api/buddies`.
- **Light mode (optional).** Settings, then *Appearance*: Dark (still the default), Light, or Match device. Every colour is now a theme variable; light mode uses a deeper leaf green for the accent so text stays readable (every text colour is at least 4.5:1 on cards). Charts, rings and the buddy week strip follow the theme; the shareable weekly-recap image keeps FitAI's dark look. The choice is saved on the device and applied before the page draws, so there's no flash.
- Privacy policy: new *Workout buddies* section on exactly what a buddy can see.
- From-scratch check before this batch: every test, every browser suite and every live feature passed; the only fix was a browser test that typed weight and reps into different exercises.

## 27 Nov 2026: smarter targets, voice logging, weekly recap (v2 batch 3)

- **Adaptive calorie target (opt-in).** FitAI estimates your real maintenance from the last 4 weeks: average calories on fully logged days, corrected by your weight trend (a straight-line fit, about 7,700 kcal per kg). It needs 10 logged days and 5 weigh-ins over 10+ days, blends with the formula until 3 weeks of data, stays within 25% of the formula, and keeps the safety floors. Turn it on in Settings, then *Calorie target*, or from the dashboard suggestion that appears when your real number differs by 100 kcal or more. Breaks use the adaptive maintenance too. New column `fitness_profiles.adaptive_target` (added automatically), `GET/PUT /api/profile/adaptive`.
- **Say what you ate.** On the Food log, *Say it*: tap the microphone (English, हिन्दी or ಕನ್ನಡ, using the browser's speech recognition) or type, e.g. "two rotis, a bowl of dal and a glass of milk". The AI splits it into foods and portions; calories come from FitAI's food database; you review and add. Without AI, a built-in reader handles plain English, uses household servings (1 medium roti = 40 g, 1 glass = 273 ml, 1 almond = 1.2 g) and says which foods it couldn't find. Logged entries are tagged `voice`. `POST /api/nutrition/describe`.
- **Weekly recap.** Monday to Sunday: workouts against plan, time, sets, volume and change from the week before, new personal records, average calories and protein against targets, weight change, water and the streak, with a one-line highlight. On the Progress page (last week or this week so far), and on the dashboard from Monday to Wednesday. *Share* makes a 1080×1350 image for WhatsApp or Instagram. `GET /api/progress/recap?which=last|this`.
- **Search ranking:** a food's name parts count as exact names, so "curd" finds Curd / Dahi before Curd Rice.
- Privacy policy: says that spoken meals are turned into text by the browser's speech service (Google in Chrome and Android, Apple in Safari) and that FitAI only receives the words.

## 26 Nov 2026: from-scratch check before batch 3

- **Fixed: packaged-food name search had stopped working.** Open Food Facts' classic search page was failing from the server every time, so every search fell back to FitAI's own foods. Search now uses their newer search service (better ranking: "nutella" finds Nutella first), asking only for products that list calories (many popular entries have no nutrition data), with the classic page as a backup. Brands from the new service ("xx:Amul") are cleaned up, and products with no nutrition data are skipped.
- **Fixed: an unknown barcode said the database "can't be reached".** Open Food Facts answers 404 for a barcode it doesn't list; that now reads as *not found* (and is remembered), while a real outage still says so.
- **Typo guesses rank last.** Indian-food typo tolerance ("chapathi", "biriyani") still works, but a guess like "Nutrela" soya chunks no longer outranks a real match such as Nutella.
- **No more multi-minute waits on a slow AI:** meal plans (40 s), workout plan notes (15 s), check-in summaries (20 s) and the dashboard tip (8 s) get no retries; the time is split between Gemini's main and backup model, so a rate-limited main model is still rescued. After that, FitAI's own engine finishes the job and says so. Coach chats and meal photos keep the patient limits.
- Open Food Facts requests now identify FitAI by its GitHub page, as they ask.

## 26 Nov 2026: fixes found checking batch 2 live

- **Fixed: a slow AI service could hold the dashboard for minutes.** The daily tip waited up to 45 seconds per try, with retries and a backup model; live, a new account's first dashboard took 2 minutes while Gemini was slow. The tip now gets one 8-second try and otherwise uses the built-in tip. Coach chats keep the more patient limits.
- **Fixed: swaps in the Hotel-room workout offered gym equipment** (barbell squats, leg press). On the road, swaps now offer only no-equipment exercises.
- **Dashboard layout:** the Water, Weigh-in and break cards use two columns on medium screens (the break card full width) and three on wide ones, so nothing is squeezed.

## 26 Nov 2026: everyday features (v2 batch 2)

- **Water tracker.** A Water card on the dashboard: one tap per glass (273 ml), with undo. The goal is about 35 ml per kg of body weight, rounded to a glass and kept between 2 and 4 litres. New table `water_logs` and `GET/POST /api/nutrition/water`.
- **Quick weigh-in** from the dashboard, in kg or lb, without opening Progress.
- **Swap an exercise mid-workout.** Machine taken, or something doesn't feel right? *Swap* offers exercises for the same muscle (then close ones) using only your equipment, keeps the planned sets, and sets today's target from the last time you did the new one. Not offered once sets are logged, so nothing is lost. `GET /api/workouts/sessions/{id}/alternatives`, `POST /api/workouts/sessions/{id}/swap`.
- **Streak freezes.** Every 7 workouts in a streak earns a freeze (up to 2). A freeze covers one extra missed day automatically, so one busy week doesn't wipe out a long streak. Shown next to the streak on the dashboard.
- **Travel and festival breaks.** Set dates (up to 21 days) and FitAI moves calories to maintenance, pauses the workout streak, and tells the coach. Travel breaks put a no-equipment **Hotel-room workout** on the dashboard; festival breaks get guilt-free festival tips. New table `breaks` and `/api/profile/breaks`.
- **Export my data.** Settings, then *Export my data*, downloads a ZIP: every record as JSON, the food log, weigh-ins and every workout set as CSV, and the original progress photos. No password hashes or sign-in codes. Limited to 5 exports an hour. `GET /api/settings/export`. The privacy policy now lists this right.
- **Coach in Hindi or Kannada.** Pick English, हिन्दी or ಕನ್ನಡ on the Coach page or in Settings. The AI coach replies in that language and script (food names as people say them, numbers in digits), and the starter questions switch too. Demo answers stay in English and say so. New column `users.coach_language` (added automatically).
- The demo account now has a few days of water logged.

## 26 Nov 2026: fixes after the trust-and-speed release

- **Security: Pillow 13.0.0.** 12.3.0 had three published security issues, and Pillow processes every uploaded photo.
- **Package updates** (replacing Dependabot PRs #14 and #15): FastAPI 0.165, Uvicorn 0.54, SQLAlchemy 2.1, Pydantic 2.14, python-multipart 0.0.34, psycopg 3.3, PyJWT 2.15, pytest 9, Ruff 0.17; lucide-react 0.577, TypeScript 5.9. `pip-audit` and `npm audit` both report nothing.
- **Fixed: rate-limit counters were never forgotten.** Every email and IP address that tried to sign in stayed in the server's memory until it restarted. They are now cleared after a minute, as the privacy policy says.
- **Fixed: the API still went to sleep.** GitHub was running the keep-awake job only every few hours. The site now wakes the API as soon as it opens, and the deployment guide shows how to add a free 10-minute pinger.

## 26 Nov 2026: trust and speed

- **Privacy policy and terms** at `/privacy` and `/terms`, written for India's DPDP Act: what FitAI stores, which services process it (including Gemini for coach chats and meal photos), how long it's kept, and how to delete it. Linked from the landing page, sign-in pages and Settings.
- **Consent at sign-up.** Creating an account needs a ticked box (18+, Terms and Privacy Policy, use of health details). Accounts made before this see a one-time prompt and can accept or sign out. Stored as `consented_at` and `consent_version` on users (columns added automatically); changing `POLICY_VERSION` in `backend/app/legal.py` asks everyone again. New endpoint `POST /api/auth/consent`; `/auth/register` now needs `accept_terms: true`.
- **Error reports with Sentry (optional).** Off until `SENTRY_DSN` (Render) and `VITE_SENTRY_DSN` (Vercel) are set. Reports leave out request bodies, query strings, sign-in tokens, cookies, local variables and user details. In the browser, Sentry downloads only after the page has loaded.
- **Weekly encrypted database backups** (`.github/workflows/backup.yml`), kept 30 days. Off until the `DATABASE_URL` and `BACKUP_PASSPHRASE` repository secrets exist. Restore steps are in the deployment guide.
- **Upgrades:** React Router 7 and Vite 8 (with its new bundler). `npm audit` now reports 0 problems. CI runs on Node 22.
- **Frontend tests:** 18 Vitest and Testing Library tests (unit conversions, progression tips, calendar file, decimal typing, sign-up consent, the consent prompt, error-report scrubbing), run in CI before the build.
- **Faster first load.** The charts library (about 430 KB) no longer loads on the landing and sign-in pages, and on other pages the text appears first while charts fill in.
- **Smaller photos.** The 46 photos are WebP now, in 640, 960 and 1280 px copies; phones download the size they need. 6.8 MB of JPG became 4.0 MB at full size.

## 24 Nov 2026: v2 begins

- **Install FitAI like a phone app.** Add it to the home screen from Chrome (one-tap Install) or iPhone Safari (Share, then Add to Home Screen; the app shows the steps). It opens full screen with its own icon and shortcuts, and opens even without a connection. Only the app itself is cached, never personal data. A dismissible invite appears on phones; Settings has an *App and reminders* section.
- **Screen stays on during workouts,** so the phone doesn't lock between sets.
- **No more 40-second first load.** A free GitHub job (`.github/workflows/keep-awake.yml`) visits the API every 10 minutes so Render's free plan doesn't put it to sleep.
- **Barcode scanning.** In *Add food*, tap the barcode button and point the camera at a packet. It uses the phone's built-in reader where there is one and the open-source ZXing reader on iPhone (downloaded only when first used). The number is looked up in Open Food Facts, and the pack's own serving size is offered. Typing the number works too. New endpoint `GET /api/nutrition/barcode/{code}`.
- **Auto-progression.** When a workout starts, each exercise gets a target from the last time you logged it (double progression): hit the top of the rep range on every set and the weight goes up (2.5 kg; 5 kg for lower-body barbell and machine lifts; 2 kg for dumbbells), otherwise aim for one more rep, or stay at the weight until every set reaches the bottom of the range. Bodyweight moves add reps; planks add 5 seconds. Shown in kg or lb, and the target fills the boxes when you tick a set.
- **Same as yesterday, and saved meals.** An empty meal offers to copy what you ate for it the day before. Any logged meal can be saved ("My usual breakfast") and added again in one tap from the top of *Add food*. New table `saved_meals` (created automatically) and endpoints under `/api/nutrition/copy` and `/api/nutrition/saved-meals`.
- **Workout reminders in your phone's calendar.** Pick a time and alert, and FitAI creates a calendar file with your training days repeating weekly, plus a Sunday check-in. It works on iPhone, Android and computers with no server or push service; a Google Calendar link is offered too. In Settings and under your plan in Workouts.
- **Fixed:** two tests in `test_lifts.py` had the same name, so one never ran.
- **Lift progress charts.** Workouts, then *Lifts & history*, shows each lift over time: the estimated 1-rep max from your best set each session (Epley formula, worked out in code), your best, the change over the last 8 weeks and how many personal records you've set. Bodyweight moves track most reps; planks track the longest hold. Finishing a workout now lists any new personal records. New endpoint `GET /api/workouts/lifts`.
- **Kilograms or pounds for lifts.** The set table, *Last time* column, lift charts, personal records and the workout total now follow the unit chosen in Settings. Weights are still stored in kg, so switching units never changes the data; 135 lb typed shows as 135 lb again.
- **Fixed: decimals in the set table.** Typing 42.5 used to lose the dot as soon as it was typed; each box now keeps exactly what you type.
- **Fixed: old achievements popping up again.** Finishing a workout listed every achievement the user hadn't opened yet, so several pop-ups could stack up and cover the summary. It now lists only the ones that workout earned, and several at once appear as one message.
- **Log every set, like a gym notebook** (learned from Hevy). During a workout each exercise has a set table: *Last time* shows what you lifted in your previous session, then kg and reps for today. One tap ticks a set, fills in last time's numbers if you left the boxes empty, and starts the rest timer. The rest timer stays pinned at the top while you scroll. Bodyweight exercises hide the kg column; timed ones (planks) log seconds. The finish screen shows total kg lifted. Stored inside the session's existing data, so no database change. Demo accounts get realistic past sets.
- **One-tap re-logging** (learned from MacroFactor). Opening *Add food* shows your recent foods; one tap adds the same portion to the chosen meal. New endpoint `GET /api/nutrition/recent`.
- **Dashboard puts today first** (learned from WHOOP's home screen). The check-in reminder moved below today's plan and numbers.
- **New look across the whole app.** Same dark theme and lime, but no longer the generic "AI website" style:
  - Fonts: Big Shoulders Display, a condensed scoreboard face, for headings and numbers; IBM Plex Sans for text (replacing Inter and Manrope).
  - Removed glows, gradient text, shine effects, blurred light blobs, small all-caps labels and text joined with "·".
  - Plain page names in the menu and titles: Coach, Meal plan, Workouts, Food log, Progress.
  - The dashboard opens on today ("Lower strength today" or "Rest day"), with goal progress and a scoreboard of today's numbers.
  - The landing page shows a sample training log and plainer copy.
  - Calories are off-white everywhere, so they never clash with fat (amber).
  - Fixed: the dashboard goal ring sat on top of the gym photo and its text was unreadable.
  - Keyboard focus is always visible; error and fallback messages no longer mention developer settings.
- **Snap your meal.** On the Nutrition page, take or choose a photo of your plate. Gemini identifies each food and estimates its portion; calories and macros come from FitAI's food database (Indian dishes and reference foods). Foods the database doesn't know use the AI's estimate and are labelled "AI estimate"; unsure items say "Not sure, please check". Users adjust grams, untick items and add the rest to a meal in one tap. Photos are shrunk on the phone before upload, processed in memory and never stored. Limits: 30 photo analyses per user per day (10 in the demo) to protect the shared free AI quota.
- **Stricter dish matching.** Found in the first live photo test: Gemini saw "dal curry" and the database lookup matched it to "Egg Curry" because both contain "curry". Photo matching now ignores a single shared word, drops generic words like "curry" or "sabzi" before trying again ("dal curry" becomes Dal Tadka), and falls back to a labelled AI estimate if nothing truly matches. The food search box keeps its forgiving typo matching.

## 17 Nov 2026

- **Choose your training days.** New plans use the weekdays the user picks (for example Tue, Thu, Sat) instead of fixed Mon/Wed/Fri. Existing plans get a **Change days** button that moves the workouts without regenerating them.
- **Today in the workout planner.** The planner opens on today's workout. On a rest day it says so and shows the next workout, instead of showing Monday's.
- **Landing page first.** The app always opens on the landing page; signed-in users see "Open dashboard".
- **Safer account deletion.** Users type DELETE before "Delete permanently" unlocks.
- **Engineering review.** All checks re-run on both databases and in the browser; 7 of 11 dependency warnings fixed with safe updates (the other 4 need major upgrades and don't affect the live site); after login, FitAI only returns to its own pages; test warnings removed; Dependabot and an editor config added; docs refreshed.

## Release 1.0: live in production (13 Nov 2026)

**Deployment**
- Frontend on Vercel, backend on Render (Singapore), database on Neon PostgreSQL, email through Brevo.
- `render.yaml` blueprint and `frontend/vercel.json` (SPA routing, long-cache assets, security headers).
- Production safety check: the API refuses to start with a weak JWT secret, a SQLite database, no email sender or no public CORS origin.
- Neon/Render `postgres://` URLs are converted to the right driver automatically.
- Real visitor IPs behind Render's proxy, so per-IP rate limits work.
- Friendly "FitAI is waking up" message while the free server starts.

**Email that works on free hosting**
- Brevo HTTPS API (Render's free plan blocks SMTP), with the Gmail API as an alternative; SMTP still works locally.
- Pasted settings are trimmed, so a stray line break can't break a key.
- API keys and passwords are replaced with `[hidden]` in every logged error.

**Correct dates for every user**
- The browser sends its time zone; "today", "this week" and streaks follow the user's own clock (India by default).
- The zone is saved on the account, and legacy names such as `Asia/Calcutta` are accepted.

**Safe public demo**
- Each "Explore the demo" click gets a private copy of the sample account, deleted after 6 hours (at most 100 at once).
- Visitors can't see each other's changes or sign each other out; the demo email domain is reserved.

**Code quality**
- ESLint 9 (frontend) and Ruff (backend), both passing.
- GitHub Actions runs lint, 95 backend tests on SQLite and PostgreSQL 16, and a production build on every push.
- `scripts/test-all.sh` runs the same checks locally.

**Presentation**
- README with live link, screenshots, architecture diagram and tech stack; guides moved into `docs/`.
- Stock photos stored in the repo, so the live site matches local.
- Mobile fixes on the workout planner header; spelling fixes.

## Phase 0: core product

**Indian food library and exercise demos**
- About 200 home-style Indian dishes, searchable by regional names and common misspellings, logged by household portions (roti, katori, dosa).
- Start-and-end photo demos with step-by-step cues for 62 of 63 exercises.

**Progress photos**
- Private front, side and back photos with a timeline and a before/after slider.
- Photos are stored privately, stripped of GPS and camera data, and served only to their owner.

**Forgot password and weekly AI check-in**
- Password reset by emailed code; unknown emails are told they aren't registered; resetting signs out other devices.
- Weekly review: a 0–100 score from workouts, logging and protein days, with next week's targets. Numbers come from code; the AI only writes the wording.

**First version**
- Accounts with email verification and a one-time code on every login.
- Six-step onboarding with BMR, TDEE, calorie and macro targets.
- AI coach (Gemini function calling over 12 backend tools, with a rule-based fallback).
- Diet planner, workout planner with guided sessions, nutrition tracker (Open Food Facts + offline database), progress tracker with trend and plateau detection, dashboard with streaks and achievements.
