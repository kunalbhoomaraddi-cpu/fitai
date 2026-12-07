# Testing Guide

## Run everything

```bash
./scripts/test-all.sh     # backend lint + tests, frontend lint + tests + type-check + production build
```

The same checks run automatically on GitHub for every push and pull request (`.github/workflows/ci.yml`):
backend tests run twice, once on SQLite and once on PostgreSQL 16.

## Backend (pytest + ruff)

```bash
cd backend && source .venv/bin/activate
pip install -r requirements-dev.txt     # once: adds ruff
ruff check .                            # lint
python -m pytest -q                     # 299 tests
```

The tests use a throwaway SQLite file, no external APIs and no LLM keys, so they are deterministic and need no network.
To run them on PostgreSQL instead, point `TEST_DATABASE_URL` at an empty database:

```bash
TEST_DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/fitai_test python -m pytest -q
```

| File | Covers |
|---|---|
| `test_calculations.py` | Mifflin-St Jeor (male, female, sex-neutral), TDEE multipliers, 500 kcal deficit cap, calorie floor, surplus cap, macro energy balance, BMI, invalid inputs, the streak rule (one rest day allowed) |
| `test_api.py` | Health, registration validation and duplicates, case-insensitive login, protected endpoints (401), profile, dashboard, nutrition CRUD **and cross-user isolation**, offline food search, weight tracking, measurements, diet generation respecting restrictions, workout generation respecting equipment, coach demo mode invoking tools, settings and password |
| `test_verification.py` | Unverified users blocked (403), wrong and right codes, 5-attempt lockout, resend cooldown, codes hashed at rest, automatic database upgrade for older databases |
| `test_login_otp.py` | Code required on every login, pending token can't reach the API, attempt lockout, single-use codes, resend cooldown |
| `test_password_reset.py` | Reset flow, unknown emails rejected, attempt limit, expiry and resend cooldown, other sessions signed out |
| `test_checkins.py` | Weekly check-in facts and score, targets, fast-weight-loss warning, AI wording with rules fallback |
| `test_photos.py` | Upload validation, EXIF/GPS stripping, thumbnails, owner-only access, demo restrictions |
| `test_indian_foods.py` | Regional names, misspellings, word-boundary matching, household portions |
| `test_exercise_demos.py` | Every generated exercise has a demo and steps |
| `test_timezone.py` | "Today" follows the user's clock (India just after midnight on a UTC server), saved time zone, legacy zone names |
| `test_meal_photo.py` | Snap your meal: database calculates (not the AI), AI estimates labelled, photo not stored, messy AI answers, AI failures, no-food photos, daily limit, login required, strict dish matching ("dal curry" never becomes "egg curry") |
| `test_lifts.py` | Lift progress (Epley estimated max capped at 12 reps, best set, personal records, bodyweight and timed moves) and auto-progression (rep ranges, add weight at the top of the range, lower-body and dumbbell jumps, add a rep, hold, fewer sets than planned, targets attached when a workout starts) |
| `test_barcode.py` | Barcode lookup: product mapped to a food with its serving size, cached, unknown codes, upstream failure, non-barcodes rejected, login required |
| `test_saved_meals.py` | Copy a meal to another day or meal, save / list / log / delete saved meals, empty meals refused, other users can't see or use them, deleted with the account |
| `test_training_days.py` | Plans on the user's chosen weekdays, moving an existing plan's days, dashboard follows the new days |
| `test_demo.py` | Each demo visitor gets a private copy, copies expire, the demo email domain is reserved |
| `test_deploy_config.py` | Production safety checks, Neon URL normalising, trimming pasted settings, keys hidden in logs, Brevo and Gmail API email |
| `test_api.py` (headers) | Security headers on API responses |
| `test_api.py` (consent) | Sign-up refused without accepting the terms, older accounts asked once, demo copies never asked |
| `test_monitoring.py` | Error reports carry no request body, query, token, cookies, user or local variables; Sentry off without a DSN; rate-limit counters are forgotten after their window |
| `test_lifestyle.py` | Water goal and logging (undo, no negatives, no future days, private), streak rules (one rest day, freezes earned and used, at most 2, break days not missed), breaks (maintenance target, dashboard, end now, limits, overlaps, privacy, coach told), a timing-out AI gets one short try for the dashboard tip, meal plans, workout notes and check-ins |
| `test_swap_export_language.py` | Swap mid-workout (same muscle, own equipment only, never one already planned, keeps sets, refused after logging or finishing), hotel-room workout needs no equipment, export ZIP (own data only, photos, CSV, no secrets), coach language in the prompt, localized starter questions, demo notice |
| `test_adaptive.py` | Waits for enough data, 2,000 kcal while losing 0.5 kg/week reads as ~2,550 maintenance, partly logged days ignored, 25% cap, blending, on/off, breaks use it, privacy |
| `test_meal_text.py` | Built-in reader portions (rotis, dal, curd, eggs, almonds, bread), unknown foods reported, AI reads Hindi while the database does the maths, AI failure falls back, Hindi without AI says so, `voice` tag, input limits |
| `test_recap.py` | Week bounds, a full week (workouts, volume, records, food, weight from the previous weigh-in, water, highlight), empty week, this week, highlights in kg or lb |
| `test_buddies.py` | Invite codes (format, any case, a new code retires the old one), pairing both ways, buddies see only workout days, plan size and streak (no food, weight, photos or email), bad, own and demo codes, at most 5 buddies, sharing off, one nudge a day and marking seen, strangers can't nudge or remove, removing ends it for both, deleting an account removes pairings, export lists buddies, the demo's sample buddy |
| `test_gap.py` | Fill my gap: every helper food exists, small gaps need nothing, options cover the gap without overdoing it, different foods in each option (whey once at most), diet and allergies (with aliases) respected, low calories left prefers lean foods and says so, readable servings, the endpoint follows today's log |
| `test_batch_b.py` | Patterns: none without data, weekends, protein on rest days, most-missed training day (and which bar is highlighted), breakfast share, sleep. Challenges: need a buddy, join, score and rank, weekly leaderboard, strangers can't see or join, sharing off hides numbers (but not your own), upcoming, 3-at-once limit, leaving and ending, finished winner, demo sample |
| `test_week_plan.py` | Week plans: variety (no lunch or dinner two days running), meal prep blocks, cook *today* when the evening before has passed, rest-day targets, vegan protein notes, days and week grocery, privacy and delete; every day within 4% of its calorie target |
| `test_programs.py` | Training blocks: phases and deload weeks for 4/6/8 weeks, next-Monday start, upcoming and finished; start and end a block; a deload week halves sets and holds the weight, and the week after continues from the pre-deload numbers; quick workouts ignore the block; privacy; demo block |
| `test_timer_log.py` | Saving a finished timer as a workout: history, stats, and every page that reads workouts still works with a session that has no exercises; input limits; login required |
| `test_ai_failover.py` | Gemini refusing with the location error: one-shot requests, the coach chat (with tool calls), workout notes and meal photos all switch to Groq; time limits shared between services; the rules only when every service fails; one service used directly; choosing the rules on purpose |
| `test_imperial_text.py` | Server-written sentences in the user's units: the weight helper, Progress insights and milestone, rule-based summary, check-in wins and pace warning in pounds |
| `test_batch_a.py` | Repeat foods (no double on the first day, catch-up, deleted days stay deleted, weekdays, pause, stop keeps entries, privacy, simultaneous requests), your own targets (replace calculated, 1,200 kcal floor, back to calculated), rest-day carbs keep the weekly total, set types and RPE kept, warm-ups left out of records and muscle sets, junk dropped, routine supersets, the report |
| `test_muscles.py` | Muscle map: helper muscles count half, ticked exercises without sets count their planned sets, cardio left off, empty map, recovery windows (72 h / 48 h, half after a light touch), targets by experience, week-by-week history, ranges on lifts and weights |
| `test_routines.py` | Your own exercises (unique names, also against the library; helpers; equipment by kind), routines (reps tidied, seconds only for timed moves, unknown exercises refused), starting a routine and logging it into lifts and the muscle map, saving a workout as a routine, deleted exercises kept in routines, privacy, export |
| `test_measures.py` | Health measures: presets, duplicates, readings, 30-day change and whether it's good news, ranges and stats, typo and date checks (presets only), edit, delete, privacy |
| `test_fasting.py` | Fasting: start (including earlier), end, ending within 5 minutes cancels, one at a time, 10–24 h goals, 36-hour backdating limit, no future times, end after start, editing without overlaps, delete, privacy between users, UTC storage, export |
| `test_grocery.py` | Grocery list: every reference food has a shopping entry, cooked to raw amounts (rice, chicken, atta), pieces and litres, rounding up, aisle order and merged meals, AI-written plans matched by name (raw amounts kept), the endpoint and its limits |
| `test_food_search.py` | Name search uses Open Food Facts' search service (brands cleaned, products without nutrition skipped), falls back to the classic search, shows FitAI's foods with a note when both are down, and ranks typo guesses after real matches |
| `test_ai_provider.py`, `test_real_llm_paths.py` | Provider selection, Gemini schema conversion, a simulated tool-calling round trip |

## Frontend

```bash
cd frontend
npm run lint          # ESLint (TypeScript + React hooks rules)
npm run typecheck     # strict TypeScript
npm test              # 86 Vitest + Testing Library tests
npm run build         # tsc + vite production build
```

| Test file | What it checks |
|---|---|
| `utils/format.test.ts` | kg/lb display and round trips (135 lb stays 135), set formatting |
| `utils/workout.test.ts` | Typed decimals and commas, "8–12" read as 8, progression tips in kg and lb |
| `utils/calendar.test.ts` | Next training date, one weekly event per day plus the check-in, escaping |
| `utils/monitoring.test.ts` | Browser error reports drop users, headers, queries, console output and clicks |
| `components/ui/Modal.test.tsx` | Sheets are named and take focus, Tab stays inside and focus returns on close, Escape closes only the top sheet |
| `components/BatchB.test.tsx` | Challenges: standings, *Not sharing*, join, new challenge options, winner; leaderboard; patterns with comparison and tip, and what's still needed when empty |
| `components/nutrition/WeekPlan.test.tsx` | Week plan: day tabs, training and rest badges, a day's protein note, prep guide and safety text; marking a meal eaten refreshes the week; delete, and the empty state |
| `components/workout/Program.test.tsx` | Training block card: start with length and start day, the current week and next deload, end a block, start the next one; deload target text |
| `pages/Timer/Timer.test.tsx` | Interval engine: prep, work and rest, sets with long rests, cool-down, yoga flows with their own times, limits, spoken words. Timer page on a fake clock: countdown, cues, beeps, pause, catching up after the phone sleeps, saving; making and deleting your own timer |
| `components/BatchA.test.tsx` | Targets: calculated shown, own grams with a live kcal total and rest-day %, saved; under 1,200 kcal refused. Repeat foods: repeat on chosen days, list and pause |
| `pages/Report/Report.test.tsx` | Report lays out weight (with chart), food, training, measurements and the Save as PDF button |
| `components/workout/Group2.test.tsx` | Muscle map rows (sets, target state, recovery wording, views); routine editor builds a routine from the picker (timed moves start at 30 sec, sets, order) and won't save without a name or exercises |
| `components/progress/Measures.test.tsx` | Latest reading and good-news colouring, quick picks hide measures already tracked, a measure opens with its range, stats and chart |
| `components/workout/NumCell.test.tsx` | Typing 42.5 key by key, letters ignored |
| `pages/Register/Register.test.tsx` | Sign-up blocked until the consent box is ticked; links to both documents |
| `components/dashboard/QuickLog.test.tsx` | Water: add a glass, undo disabled at zero, number restored if saving fails; weigh-in in lb saved as kg, impossible numbers refused; ending a break |
| `components/workout/SwapExercise.test.tsx` | Alternatives listed and the picked one swapped |
| `components/WeeklyRecap.test.tsx` | Week label, headline numbers in kg and lb, highlight, records and share button |
| `components/nutrition/DescribeMeal.test.tsx` | Typed meal to foods, unticking one, logged with the `voice` tag, foods not found, typing when the browser can't listen |
| `components/ConsentGate.test.tsx` | One-time prompt: hidden once accepted, needs the tick, records consent, sign-out option |

## End-to-end journey (manual checklist)

1. Register → 2. Complete the 6-step onboarding → 3. Dashboard shows your numbers → 4. Coach: ask "How many calories should I consume?" (a tool card appears) → 5. Diet Planner: generate, swap a food, mark a meal eaten, save → 6. Workout Planner: generate, open an exercise demo, start, complete sets with the rest timer, finish → 7. Nutrition: search "jolada rotti", add 2 rotis → 8. Progress: log a weight, add a progress photo → 9. Weekly Check-in: run it → 10. Log out, then try **Explore the demo**. Also check at a 390 px width.

## Testing with a real Gemini key

Add `GEMINI_API_KEY` to `backend/.env`, restart, and ask the coach "How much weight have I lost this month?". The response metadata should show the Gemini model, with *Weight history* in the tools list.
