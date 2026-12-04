# API Documentation

Base URL: `http://127.0.0.1:8000/api`. Interactive OpenAPI docs: **http://127.0.0.1:8000/docs**

Authentication: `Authorization: Bearer <access_token>` from `/auth/register`, `/auth/login` or `/auth/demo`. Errors return `{"detail": "message"}`, and validation errors add `errors: [{field, message}]`.

## Auth
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | `{full_name, email, password, accept_terms: true}` → `{access_token, user, verification}`. Password must be at least 8 characters, with a letter and a number. Sends a 6-digit code; every other endpoint returns **403** until it's verified |
| POST | `/auth/login` | `{email, password}`. With two-step login on → `{otp_required, otp_token, email_masked, delivery}` and a code is emailed (no session yet). Otherwise → token |
| POST | `/auth/login/verify` | `{otp_token, code}` → `{access_token, user}`. 5 attempts; a new login cancels the previous pending one |
| POST | `/auth/login/resend` | `{otp_token}` → new code (60 s cooldown) |
| POST | `/auth/demo` | Creates or resets the labelled demo account → token |
| GET | `/auth/me` | Current user (works before verification). `needs_consent` is true until the current Privacy Policy is accepted |
| POST | `/auth/consent` | Records acceptance of the current Terms and Privacy Policy; returns the user |
| POST | `/auth/verify-email` | `{code: "123456"}` → verified user. 5 attempts per code |
| POST | `/auth/resend-code` | Sends a new code (60 s cooldown) → `{delivery: email|console}` |
| POST | `/auth/logout` | 204 (stateless JWT; the client discards the token) |

## Profile & calculations
| Method | Path | Description |
|---|---|---|
| GET | `/profile` | Fitness profile, or `null` before onboarding |
| PUT | `/profile` | Create or update (metric values). Completes onboarding |
| GET | `/profile/targets` | `{bmi, bmr, tdee, calories, macros, disclaimer}` |
| POST | `/profile/calculate` | Calculator for arbitrary inputs `{weight_kg, height_cm, age, gender, activity_level, goal}` |
| PUT | `/profile/macros` | `{custom: {protein_g, carbs_g, fat_g} \| null, rest_day_carbs_pct: 0–40}`. Your own targets (at least 1,200 kcal) and lower-carb rest days; returns today's targets with `macro_plan`, `calculated_macros`, `day_type` (training\|rest) and `carb_cycle {training_carbs_g, rest_carbs_g, average_carbs_g, training_days}` |
| GET | `/profile/adaptive` | Adaptive maintenance estimate: `{enabled, status: ready\|collecting, formula_tdee, tdee, estimated_tdee, logged_days, weigh_ins, weigh_span_days, needs, confidence, avg_intake, weekly_change_kg, difference, capped}` |
| PUT | `/profile/adaptive` | `{enabled}` → the resulting targets. When on and ready, every target uses the adaptive maintenance |
| GET | `/profile/breaks` | `{active, upcoming[]}`: travel or festival breaks (`{id, kind, label, start_on, end_on, note, active, days_left}`) |
| POST | `/profile/breaks` | `{kind: travel\|festival, start_on, end_on, note?}` → the break. Up to 21 days, starting today to 90 days ahead, no overlaps (409). While active: maintenance calories in every target, streak paused, coach told |
| POST | `/profile/breaks/{id}/end` | Ends it today (one that hasn't started is removed) |

## Dashboard
| GET | `/dashboard?refresh_recommendation=false` | Everything the dashboard needs: weight series, today's macros, 14-day history, workouts, upcoming workout, AI or rule-based daily recommendation (cached per day), quote, achievements, challenges, `water` (today) and `break` (active or null) |
|---|---|---|

## AI coach
| Method | Path | Description |
|---|---|---|
| GET | `/coach/status` | Active provider, model, `is_real_llm` and configuration message |
| GET | `/coach/suggestions` | Suggested prompts, in the user's coach language |
| POST | `/coach/chat` | `{message, conversation_id?}` → `{conversation_id, user_message, message: {content, cards[], tools_used[], provider}, is_real_llm, notice}` |
| GET | `/coach/conversations` | Conversation list |
| GET / DELETE | `/coach/conversations/{id}` | Messages, or delete |
| POST | `/coach/save` | Save a recommendation to the dashboard |
| GET | `/coach/saved` | Saved recommendations |

**Card types** in `message.cards`: `metrics`, `macros`, `weight_trend`, `workout`, `foods`, `nutrition_day`, `insights`, `saved`, `profile`.

## Diet planner
| Method | Path | Description |
|---|---|---|
| POST | `/diet/generate` | `{calorie_target?, protein_g?, carbs_g?, fat_g?, diet_preference?, food_restrictions?, meals_per_day: 3|4|5, budget, food_preferences?, use_ai}` |
| GET | `/diet/plans`, `/diet/plans/latest`, `/diet/plans/{id}` | List, latest or one plan |
| POST | `/diet/plans/{id}/save` | Mark as saved |
| POST | `/diet/plans/{id}/regenerate-meal` | `{slot}` |
| POST | `/diet/plans/{id}/replace-item` | `{slot, item_index}`: swaps a food for an equivalent with the same role and similar calories |
| POST | `/diet/plans/{id}/complete-meal` | `{slot, completed, log_to_tracker}`. Logs to or removes from the nutrition tracker |
| DELETE | `/diet/plans/{id}` | Delete (409 for a day that belongs to a week plan: delete the week instead) |
| POST | `/diet/week` | `{style: variety\|prep, start: today\|monday, diet_preference?, food_restrictions?, meals_per_day, budget, food_preferences?}`. Seven day plans, each fitted to that day's targets (rest-day carb cycling applies). *Variety* never repeats a lunch or dinner two days running; *prep* uses one lunch and one dinner for days 1-3 and another for days 4-7. Built from the food database |
| GET | `/diet/week/latest`, `/diet/week/{id}` | `{id, title, style, start_on, days[{date, weekday, day_type, plan}], average_calories, dishes, prep[{cook_on, cook_day, covers, cook[{key, name, grams, days, dishes, note}], fresh[...]}], safety}`. Each `plan` is a normal day plan, so the `/diet/plans/{id}/...` actions work on it. Week days don't appear in `/diet/plans` |
| GET | `/diet/week/{id}/grocery` | One grocery list for all seven days (`days: 7`) |
| DELETE | `/diet/week/{id}` | Delete the week and its days |

## Workouts
| Method | Path | Description |
|---|---|---|
| POST | `/workouts/generate` | `{goal?, experience?, training_days?, days_per_week?, equipment?, duration_minutes?, split, target_muscles[], recovery, use_ai}`. `training_days` = weekdays such as `["Tue","Thu","Sat"]` |
| GET | `/workouts/plans`, `/workouts/plans/active`, `/workouts/plans/{id}` | Plans |
| POST / DELETE | `/workouts/plans/{id}/save`, `/workouts/plans/{id}` | Save or delete |
| POST | `/nutrition/photo` | Multipart `file` (JPG/PNG/WebP, ≤15 MB). Returns `{items[{name, grams, portion, calories, protein_g, carbs_g, fat_g, per_100g, basis: database\|ai_estimate, source_id, confidence}], totals, note}`. Nothing is saved; add items with `POST /nutrition/entries` (`source: "meal_photo"`). Needs Gemini; 30 photos per user per day (10 in the demo) |
| PATCH | `/workouts/plans/{id}/days` | `{training_days}`: move the plan's workouts to these weekdays (same count as the plan) |
| PUT | `/workouts/plans/{id}/program` | `{weeks: 4\|6\|8, start: today\|monday}`: run the plan as a training block (also saves it). Deload weeks: week 4 of 4, week 6 of 6, weeks 4 and 8 of 8. Plans then include `program{weeks, start_on, end_on, deload_weeks, status: upcoming\|active\|finished, week, starts_in, phase: settle\|build\|push\|deload, title, text, deload, next_deload_on, schedule[]}` (null without a block) |
| DELETE | `/workouts/plans/{id}/program` | End the block |
| POST | `/workouts/sessions/timer` | `{name, seconds: 60-14400, kind: intervals\|flow, rounds}`: save a finished interval, HIIT, yoga or stretch timer as a completed workout (no exercises), so it counts in history, streaks, weekly totals and buddy challenges |
| | | In a deload week, a workout started from the plan has about half the sets (`sets`, with `planned_sets` and `deload: true` on each exercise) and targets with `action: deload` at the usual weight. Deload sessions are skipped when working out the next target, so progression carries on from the week before |
| POST | `/workouts/sessions/start` | `{plan_id?, day_index, travel?, routine_id?}`. Starts a session (`routine_id` starts one of your routines) (`travel: true` gives a no-equipment Hotel-room workout); any other in-progress session is abandoned. Each exercise gets `target: {action, kg, reps, last_kg, last_reps}` from the last time it was logged (auto-progression, kg) |
| GET | `/workouts/sessions/active` | Current session |
| GET | `/workouts/sessions/{id}/alternatives?index=` | Up to 6 replacements for one exercise in a running workout: same muscle first, user's equipment only, none already in the session |
| POST | `/workouts/sessions/{id}/swap` | `{index, exercise_id}` → session with the exercise replaced (same sets, new target, `swapped_from`). 409 if sets are logged or the workout finished |
| PATCH | `/workouts/sessions/{id}` | `{exercises?, status?}` (at most 40 exercises). Each exercise may carry `set_log: [{kg, reps, done}]`; past logs power the *Last time* column. `completed` computes duration and returns `new_achievements` (only those this workout earned) |
| GET | `/workouts/lifts?weeks=4..520` | Per-lift progress (default 52 weeks) from logged sets, most-trained first: `{exercise_id, name, kind: weighted\|bodyweight\|timed, unit, metric, sessions, latest, best, change_8w, prs, points[{date, value, label, kg, reps, volume, pr}]}` (kg and reps let the app show the set in kg or lb). Weighted value = estimated 1-rep max (Epley, capped at 12 reps) |
| GET | `/workouts/sessions` | Completed history |
| GET | `/workouts/stats` | Totals, streak, `streak_freezes`, `frozen_days`, `best_streak`, `streak_paused`, last 7 days, 8-week counts |
| GET | `/progress/recap?which=last\|this` | Weekly recap (Mon–Sun): workouts, prs, nutrition, weight, water, streak, highlight, empty |
| GET | `/workouts/library?muscle=&equipment=` | Built-in exercise library |
| GET | `/workouts/exercise-info?name=` | wger enrichment (image, IDs) with library fallback |
| GET | `/workouts/muscles` | Muscle map: per muscle `{muscle, sets, target_low, target_high, status: none\|low\|good\|high, last_trained, hours_since, recovery: fresh\|recovering\|ready, ready_at}` for the last 7 days, plus `total_sets` and `summary`. A finished set counts 1 for the main muscle and 0.5 for helpers; targets by experience (beginner 6–15, intermediate 10–20, advanced 12–22); recovery 72 h for big muscles and 48 h for small ones after 3+ sets, half that after a light touch |
| GET | `/workouts/weekly?weeks=4..260` | Week by week (Monday start): `{week_start, workouts, sets, volume_kg, muscles{}}` |
| GET | `/workouts/catalogue` | Every exercise a routine can use: your own first (`custom: true`, id `c<n>`), then the library, each with `kind: weighted\|bodyweight\|timed` |
| GET / POST | `/workouts/custom-exercises` | Your exercises; add `{name, muscle, secondary[≤3], kind, equipment[], notes?}`. Names are unique (also against the library); up to 100 |
| PUT / DELETE | `/workouts/custom-exercises/{id}` | Edit or delete. Past workouts and routines keep their copy |
| GET / POST | `/workouts/routines` | Your routines (most recently used first): `{id, name, exercises[{exercise_id, name, muscle, sets, reps, rest_seconds, custom, timed, missing}], muscles, sets, minutes, last_used_at}`; create `{name, exercises[{exercise_id, sets 1–10, reps, rest_seconds 0–600}]}` (1–20 exercises, up to 50 routines) |
| POST | `/workouts/routines/from-session` | `{session_id, name?}`: save a finished workout as a routine (the exercises and number of sets actually done) |
| PUT / DELETE | `/workouts/routines/{id}` | Replace or delete |

## Nutrition
| Method | Path | Description |
|---|---|---|
| GET | `/nutrition/search?q=` | `{results[], source: open_food_facts|reference, warning}` |
| GET | `/nutrition/day?date=YYYY-MM-DD` | Entries, totals, by-meal breakdown, targets |
| GET | `/nutrition/water?date=` | `{date, ml, goal_ml, glasses, goal_glasses}`. Goal ≈ 35 ml/kg, 2–4 L |
| POST | `/nutrition/water` | `{ml: -2000..2000, date?}` adds (or undoes) water; never below 0, not for future days |
| POST | `/nutrition/describe` | `{text}` (2–500 chars, any of English/Hindi/Kannada) → `{text, items[], totals, source, notice, not_found[]}`; items have the meal-photo shape. Nothing is saved |
| POST | `/nutrition/entries` | `{meal, name, quantity_g, calories, protein_g, carbs_g, fat_g, source, eaten_on?}` |
| PATCH / DELETE | `/nutrition/entries/{id}` | Edit or delete (owner only) |
| GET | `/nutrition/history?days=14` | Daily totals |
| GET | `/nutrition/recent?limit=8` | The user's most recently logged distinct foods (name, quantity_g, macros, source), newest first, for one-tap re-logging |
| GET | `/nutrition/barcode/{code}` | Packaged food by barcode (8 to 14 digits) from Open Food Facts: `{found, result, warning}`. `result` is a food like search results, with the pack's serving size in `servings` when the label gives one. Cached for a day |
| POST | `/nutrition/copy` | `{from_date, to_date, meal, to_meal?}`: copies one meal's foods to another day. 400 if nothing was logged |
| GET | `/nutrition/saved-meals` | The user's saved meals: `{id, name, meal, items[], totals}` |
| POST | `/nutrition/saved-meals` | `{name, eaten_on, meal}`: saves that day's logged meal (up to 30 saved meals, 25 foods each) |
| POST | `/nutrition/saved-meals/{id}/log` | `{eaten_on?, meal?}`: logs every food in the saved meal |
| DELETE | `/nutrition/saved-meals/{id}` | Deletes a saved meal |

## Progress
| Method | Path | Description |
|---|---|---|
| GET / POST | `/progress/weights` | List, or add `{weight_kg, recorded_on?, note?}` (syncs the profile's current weight) |
| DELETE | `/progress/weights/{id}` | Delete |
| GET / POST / DELETE | `/progress/measurements[/{id}]` | Body measurements (cm) |
| PUT | `/progress/target` | `{target_weight_kg}` |
| GET | `/progress/analysis` | Deterministic weight, workout and nutrition analysis with insights |
| POST | `/progress/ai-analysis` | LLM narrative grounded in the analysis (rule-based in demo mode) |
| GET | `/progress/achievements` | Evaluates and returns all badges |
| POST | `/progress/achievements/seen` | Marks notifications seen |
| GET | `/progress/challenges` | Weekly challenges |
| GET | `/progress/weights?days=7..3650` | Weigh-ins for the period (default 365 days) |
| GET / POST | `/progress/measures` | Health measures you track, each with `latest`, `change_30d`, `trend`, `good` (is the change good news) and `spark`, plus `presets`; add `{name, unit, better: up\|down\|none}` (up to 20) |
| GET | `/progress/measures/{id}?range=1m\|3m\|6m\|1y\|all` | One measure with `points[{id, date, value}]` and `stats{min, max, average}` |
| PUT / DELETE | `/progress/measures/{id}` | Rename or remove (with its readings) |
| POST | `/progress/measures/{id}/entries` | `{value, recorded_on?}`. Preset measures refuse impossible numbers (a heart rate of 650); no future dates |
| DELETE | `/progress/measures/{id}/entries/{entry_id}` | Delete a reading |

## Settings
| Method | Path | Description |
|---|---|---|
| GET / PUT | `/settings` | `{full_name?, ai_provider_pref?, unit_system?, coach_language?: en\|hi\|kn}` |
| GET | `/settings/export` | ZIP of everything stored about the user: `fitai-data.json`, `food_log.csv`, `weights.csv`, `workout_sets.csv`, `photos/`. No password hashes or codes. 5 per hour |
| POST | `/settings/password` | `{current_password, new_password}` |
| DELETE | `/settings/account` | Deletes the user and all their data |

## Health
`GET /api/health` → `{"status":"ok", "environment", "ai": {gemini, groq, mock}}`


## Forgot password

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/forgot-password` | `{email}` | If the account exists, emails a 6-digit code and returns `{detail, reset_token, delivery, expires_in_minutes, resend_in_seconds}`. Unknown email → `404` ("No FitAI account found…"); demo account → `400`. Rate-limited per IP. |
| POST | `/api/auth/forgot-password/resend` | `{reset_token}` | 60-second cooldown (`429` if sooner). |
| POST | `/api/auth/reset-password` | `{reset_token, code, new_password}` | Codes are single-use, expire after 15 minutes and allow 5 attempts. On success the password is set and **every existing session is revoked**. |

`POST /api/settings/password` now returns `200 {detail, access_token}`. It signs out other devices; the client stores the new token so the current session continues.

## Weekly check-ins

| Method | Path | Notes |
|---|---|---|
| GET | `/api/checkins/current` | `{week_start, due, checkin}`. `due` is true when this week (starting Monday) has no check-in yet. |
| POST | `/api/checkins/generate` | Builds this week's check-in from the last 7 days, replacing any existing one for the same week. Returns `{id, score, facts, summary:{headline, wins[], focus[], next_week[]}, generated_by, is_ai, notice}`. AI rate-limited. |
| GET | `/api/checkins` | History, newest first (up to 26). |
| DELETE | `/api/checkins/{id}` | Deletes one of your check-ins. |

`facts` and `score` are deterministic. Score = 40 × min(workouts / planned, 1) + 30 × min(days logged / 5, 1) + 30 × min(protein days / 4, 1). A protein day means reaching at least 90% of the target. The weight change compares this week's average with the previous week's. Weight loss faster than about 1% of body weight per week is flagged.

## Fill my gap, fasting and grocery list

| Method | Path | Notes |
|---|---|---|
| GET | `/api/nutrition/gap?date=` | Protein still to eat today and up to 3 ways to cover it from everyday foods (curd, paneer, eggs, dal, sprouts, chicken, whey…), within the calories left and the person's diet and allergies. `{status: on_track\|suggest\|partial\|none, protein_gap, kcal_left, options: [{items: [{key, name, label, grams, calories, protein_g, carbs_g, fat_g}], protein_g, calories, within_calories}], note}`. No AI. |
| GET | `/api/fasting` | `{active, history (30), stats: {fasts_30d, goals_met_30d, longest_hours, average_hours}, limits}`. Each fast: `{id, started_at, ended_at, target_hours, goal_at, hours, goal_met, active}` (UTC, ending in `Z`). |
| POST | `/api/fasting/start` | `{target_hours: 10–24, started_at?}`. `started_at` can be up to 36 hours ago, not in the future. `409` if a fast is already going; `422` if it overlaps another. |
| POST | `/api/fasting/end` | `{ended_at?}` (after the start, not in the future). `404` if not fasting. |
| PATCH | `/api/fasting/{id}` | `{started_at?, ended_at?, target_hours?}`. No overlaps, at most 72 hours. |
| DELETE | `/api/fasting/{id}` | `204`. |
| GET | `/api/diet/plans/{id}/grocery?days=1..14` | The plan's foods as raw shop amounts for that many days, grouped by aisle (cooked rice → raw rice, roti → atta, eggs and fruit in pieces, oil in ml), rounded up. `{days, groups: [{category, items: [{name, amount, unit, text, meals}]}], also, note}`. |

## Workout buddies

| Method | Path | Notes |
|---|---|---|
| GET | `/api/buddies` | `{code, sharing, max_buddies, buddies[], nudges[], demo}`. Makes your invite code (e.g. `K7QM-2XRP`) on first use. Each buddy: `{id, name, since, sharing, activity, nudged_today}`; `activity` is `null` when they've turned sharing off, otherwise `{week[7]:{date, trained, future}, workouts_this_week, planned_per_week, streak, on_break, trained_today, last_workout}` on the buddy's own clock. `nudges` are unseen nudges from the last 3 days. |
| POST | `/api/buddies/join` | `{code}` (any case, dash optional). `201` and the new overview. `404` unknown code, `422` malformed or your own, `409` already paired or 5 buddies on either side. 10 tries an hour. |
| POST | `/api/buddies/code` | Makes a new code; the old one stops working, existing buddies stay. |
| PUT | `/api/buddies/sharing` | `{sharing: bool}`. Off: buddies see only your first name. |
| DELETE | `/api/buddies/{buddy_id}` | Ends the pairing for both people and removes nudges between them. `204`. |
| POST | `/api/buddies/{buddy_id}/nudge` | One per buddy per day (`429` after that). |
| POST | `/api/buddies/nudges/seen` | Marks your nudges as seen. |

A buddy never sees food, weight, measurements, photos, email or coach chats. The demo shows a sample buddy (`id 0`, not a real account); joining, new codes and sharing return `403` there. Deleting an account removes its pairings and nudges.

## Progress photos

| Method | Path | Notes |
|---|---|---|
| GET | `/api/photos` | Your photos (metadata only), newest first. |
| POST | `/api/photos` | `multipart/form-data`: `file` (JPG/PNG/WebP, ≤ 15 MB), `pose` (`front`/`side`/`back`), `taken_on` (YYYY-MM-DD, not in the future), `note` (optional). The server rotates the image upright, **removes all EXIF/GPS metadata**, and stores a 1600 px JPEG plus a 480 px thumbnail. Max 300 photos per user. Demo account → `403`. |
| GET | `/api/photos/{id}/image?size=full\|thumb` | JPEG bytes. Requires the owner's token (`404` for anyone else). |
| PATCH | `/api/photos/{id}` | `{pose?, note?}` |
| DELETE | `/api/photos/{id}` | Permanently deletes. Deleting your account deletes all photos. |

Photos are stored in the database (`progress_photos` table), so they move with it (SQLite locally, Neon in the cloud). Each set of three photos is about 0.5–1 MB.

## Repeat foods
| Method | Path | Description |
|---|---|---|
| GET | `/nutrition/repeats` | Foods that log themselves: `{id, meal, name, quantity_g, calories, protein_g, carbs_g, fat_g, weekdays (0 = Monday), days_text, start_on, active}` |
| POST | `/nutrition/repeats` | `{entry_id, weekdays?}`: repeat a logged food (every day if `weekdays` is left out). Each due day gets one entry with `source: "repeat"`, added when the food log or dashboard opens (up to 14 days back); a deleted day isn't added again. Up to 30 |
| PATCH | `/nutrition/repeats/{id}` | `{weekdays?, active?}`: change days, pause or resume |
| DELETE | `/nutrition/repeats/{id}` | Stop repeating; foods already logged stay |

`GET /nutrition/day` also returns `repeat_ids` (`{entry_id: repeat_id}` for that day) and `targets.day_type` / `targets.custom`.

## Set logging and report
| Method | Path | Description |
|---|---|---|
| PATCH | `/workouts/sessions/{id}` | Each exercise may also carry `note` (≤300 characters) and `superset_next`; each set may carry `kind: warmup\|drop\|failure` and `rpe` (5–10 in half steps). Anything else is dropped. Warm-up sets don't count for records, muscle sets or volume |
| POST | `/workouts/routines` | Items may set `superset_next` (ignored on the last exercise) |
| GET | `/progress/report?weeks=4\|8\|12` | Printable summary: `person`, `weight {points, weekly, first, last, change, weigh_ins}`, `food {days_logged, averages, protein_days, calorie_days, targets}`, `training {workouts, per_week, minutes, sets, volume_kg, lifts[]}`, `body[]`, `health[]`, `water`, `fasting`, `note` |

## Patterns and challenges
| Method | Path | Description |
|---|---|---|
| GET | `/progress/patterns?weeks=4\|8\|12` | `{patterns[{key, title, text, tone: watch\|info\|good, tip, unit, focus, compare[{label, value}]}], logged_days, workouts, needs[], note}`. Keys: `protein_rest_days`, `weekends`, `weight_weeks`, `missed_day`, `sleep`, `breakfast`; each appears only with enough data in both groups |
| GET | `/buddies` | Also returns `leaderboard[{id, name, you, workouts, sets, rank}]` (this week; buddies not sharing are left out) and `challenges[{id, title, metric, unit, start_on, end_on, status: upcoming\|active\|finished, days_left, starts_in, creator, is_creator, joined, members[{id, name, you, value, hidden, rank}], leaders, winners}]` |
| POST | `/buddies/challenges` | `{metric: workouts\|sets\|minutes, weeks: 1\|2\|4, start: today\|monday, title?}`. Needs a buddy; up to 3 running at once; you join automatically. Not in the demo |
| POST | `/buddies/challenges/{id}/join` | Join a buddy's challenge (404 if you're not their buddy; 409 once finished) |
| POST | `/buddies/challenges/{id}/leave` | Leave; the creator leaving ends it for everyone |
