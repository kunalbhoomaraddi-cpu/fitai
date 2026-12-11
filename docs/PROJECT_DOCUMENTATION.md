# FitAI — Complete Project Documentation

**Author:** Kunal Bhoomaraddi · **As of:** 24 November 2026

| | |
|---|---|
| **Live app** | https://fitai-app-pink.vercel.app (tap **Try the demo**, no sign-up needed) |
| **Source code** | https://github.com/kunalbhoomaraddi-cpu/fitai (public) |
| **Backend API** | https://fitai-api-nmtc.onrender.com/api/health |
| **Status** | Live in production · 299 automated tests passing on every push |

---

## Contents

1. [Project summary](#1-project-summary)
2. [Architecture and tech stack](#2-architecture-and-tech-stack)
3. [Phase 0: the first version](#3-phase-0-the-first-version)
4. [Feature additions](#4-feature-additions)
5. [Research, design review and quality audit](#5-research-design-review-and-quality-audit)
6. [Phase 1: production readiness](#6-phase-1-production-readiness) (plus the 17 Nov improvements)
7. [Going live](#7-going-live)
8. [Security](#8-security)
9. [Repository, CI and documentation](#9-repository-ci-and-documentation)
10. [Testing](#10-testing)
11. [Demo script for the screen share](#11-demo-script-for-the-screen-share)
12. [Known limits (version 2.0, final)](#12-known-limits-version-20-final)
13. [Timeline of the whole project](#13-timeline-of-the-whole-project)

---

## 1. Project summary

FitAI is an AI fitness coach that checks the user's real numbers before it answers. It turns a person's profile, meals, workouts and weigh-ins into calorie and macro targets, meal plans, training programmes and weekly reviews.

**The core idea:** the AI never guesses numbers. It calls backend tools that run proven formulas on the user's own data, then explains the result in plain language.

**Goals set at the start**
- A working MVP on a short timeline, without unnecessary complexity.
- A premium dark interface: charcoal background with an electric lime accent (`#C6F36B`).
- A demo mode that works without any API keys.
- Free tools only: Gemini free tier, Open Food Facts, wger, free hosting.

**Where it stands today**
- Live on the internet with real accounts, email login codes and a working AI coach.
- Built for Indian users: about 200 home-style dishes, household portions and India-time dates.
- Code on GitHub with automated tests, linting and clear documentation.

---

## 2. Architecture and tech stack

```mermaid
flowchart LR
  U["User's browser"] --> V["Vercel<br/>React app"]
  V -- "HTTPS + login token + time zone" --> R["Render<br/>FastAPI backend"]
  R --> N[("Neon<br/>PostgreSQL")]
  R --> G["Google Gemini<br/>AI coach"]
  R --> B["Brevo<br/>email codes"]
  R --> O["Open Food Facts<br/>+ wger"]
```

**How a coach question works:** the browser sends the question to the backend. The agent loop asks Gemini, Gemini requests a tool (for example "weight history"), and the backend runs that calculation on the user's data. Gemini then explains the result, and the answer appears as a structured card.

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, Recharts, React Router 6, Lucide icons |
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, PyJWT, bcrypt, Pillow, httpx |
| Database | PostgreSQL on Neon (production), SQLite (local development) |
| AI | Google Gemini with function calling; Groq and a rule-based engine as fallbacks |
| External data | Open Food Facts (food), wger and free-exercise-db (exercises), Unsplash (photos) |
| Email | Brevo HTTPS API (live); Gmail API and SMTP supported |
| Hosting | Vercel (frontend), Render (backend, Singapore region), Neon (database) |
| Quality | pytest, Ruff, ESLint 9, GitHub Actions |
| Packaging | Docker Compose, `start.sh` one-command local start |

**Code layout**

| Folder | What's inside |
|---|---|
| `backend/app/routers/` | HTTP endpoints: auth, coach, diet, workouts, nutrition, progress, photos, check-ins, settings |
| `backend/app/services/` | Business logic: calculations, meal engine, workout programming, trends, email, demo |
| `backend/app/ai/` | AI providers (Gemini, Groq, mock), prompts, agent loop |
| `backend/app/tools/` | The 12 tools the AI coach can call |
| `backend/app/models/`, `schemas/` | Database tables and request/response shapes |
| `backend/app/data/` | Food database, Indian dishes, meal templates, exercise library, quotes |
| `backend/app/utils/` | Time zones, rate limiting, key hiding, HTTP helpers |
| `frontend/src/` | Pages, components, layouts, hooks, services, context |
| `docs/` | Guides, changelog, screenshots |
| `scripts/` | Dev, test, reset and setup helpers |

---

## 3. Phase 0: the first version

The first version was delivered as a ZIP with a README, an example settings file, Docker setup and tests. It then ran locally on the Mac with a Gemini key.

| Feature | What it does |
|---|---|
| **Accounts** | Registration, email verification with a 6-digit code, a one-time code on every login, JWT sessions, account deletion |
| **Onboarding** | Six guided steps (metric or imperial) with a live preview of BMR, TDEE, calorie target and macros |
| **Calculations** | Mifflin-St Jeor BMR, activity multipliers, safe deficit and surplus caps, calorie floor, macro split, BMI |
| **Dashboard** | Goal-progress ring, daily AI recommendation, weight, calorie and protein charts, streaks, challenges, achievements |
| **AI coach** | Persistent conversations, Gemini tool calling over 12 backend tools, structured answer cards, suggested prompts |
| **Diet planner** | 3–5 meal plans matched to calories, macros, diet type, restrictions and budget; swap foods; regenerate meals; mark meals eaten. Whole-week plans (variety or meal prep) with a prep guide and one week grocery list |
| **Workout planner** | Push/Pull/Legs, Upper/Lower, Full Body, beginner, muscle-building, fat-loss and custom splits matched to equipment; guided sessions with set tracking and a rest timer; 4, 6 or 8 week training blocks with deload weeks; interval, HIIT and yoga timer with spoken cues |
| **Nutrition tracker** | Open Food Facts search with an offline reference database, custom foods, 14-day history |
| **Progress tracker** | Weight and body measurements, weekly averages, 4-week regression trend, plateau detection, milestones |
| **Demo mode** | A clearly labelled 9-week sample account; the coach falls back to a rule-based engine without API keys |

**Moving to GitHub:** the project moved to `~/Developer/FitAI` (old zips archived in `~/Developer/FitAI-archive`) and was backed up to a GitHub repository. First commit: `b983d86`.

---

## 4. Feature additions

### 4.1 Forgot password and weekly AI check-in (commit `a582d65`)

**Forgot password**
- The user enters their email and receives a reset code.
- If the email isn't registered, the page says so instead of pretending to send a code.
- Codes are hashed, limited to 5 attempts, expire after 15 minutes, and can be resent after 60 seconds.
- Changing the password signs out every other device. Each login token records when it was issued, and older tokens are rejected.

**Weekly AI check-in**
- A 0–100 consistency score: 40 points for workouts, 30 for logging on 5 days, 30 for hitting protein on 4 days.
- Shows the week's wins, weight change, warnings (such as losing weight too fast) and next week's targets.
- The facts are calculated in code; the AI only writes the wording, with a rules engine as fallback.

### 4.2 Progress photos (commit `ca0828f`)

- Front, side and back photos with a timeline and a before/after comparison slider.
- Photos are straightened automatically, stripped of GPS and camera data, and resized (1680 px full size, 480 px thumbnail).
- Stored privately and served only to their owner through a signed-in request.
- Bug fixed after testing: the front/side/back switch wasn't changing the photo.

### 4.3 Indian food library and exercise demos (commit `dd25808`)

**Indian food**
- About 200 home-style dishes (jolada rotti, girmit, dosa, dal, biryani and more).
- Search works with regional names and common misspellings (fuzzy matching).
- Short words match whole words only, so "dal" doesn't match "dalimbe".
- Portions are household units shown as chips: 1 roti, 1 katori, 1 dosa, with a count stepper.

**Exercise demos**
- Start-and-end position photos with step-by-step cues for 62 of 63 exercises.
- 21 exercises were added to the library; side plank is timed, and chest dips are left out for beginners.

---

## 5. Research, design review and quality audit

**Competitor research:** similar fitness and nutrition apps were reviewed, and improvements were suggested. From those, the Indian food library and the exercise demos (section 4.3) were chosen and built.

**Developer review:** a list of pending work was drawn up and split into Phase 1, 2 and 3. Phase 1 became section 6.

**Redesign attempt, rejected**
- A complete new light "Training log" design was made in Figma and in code.
- After trying it, the decision was that the original dark design was better.
- The project was restored to the original design from Git. Rule kept since then: protect the original dark look.

**Quality audit of the restored design (laptop and phone)**

| Problem found | Fix |
|---|---|
| Nutrition page wider than the phone screen (414 px on a 390 px phone) | Grid columns allowed to shrink |
| Progress page wider than the phone screen (546 px) | Grid fixes, scrollable weekly table |
| "Start workout" button cut off | Card header wraps on small screens |
| Chart axes showing odd decimal values | Rounded "nice" tick values, whole-number axes, legend added |
| Achievement pop-ups and confetti on every demo visit | Turned off for demo accounts |
| Blank landing sections when animations didn't fire | 2.5-second fallback shows them |
| Wrong plurals ("1 workouts", "1 days") | Proper singular and plural text |
| Spelling | Checked with codespell and a spell checker: no visible spelling mistakes |

---

## 6. Phase 1: production readiness

Commit `f418c6d`, "Phase 1 updates" (62 files).

### 6.1 Correct dates in the user's time zone
- **Problem:** servers run on UTC, so a meal logged in India at 12:30 a.m. counted toward the previous day.
- **Fix:** the browser sends its time zone with every request; FitAI saves it on the account; every "today", "this week" and streak uses the user's local date. India is the default.
- Chrome still sends the old name "Asia/Calcutta", so legacy names are translated.

### 6.2 Private demo copies
- **Problem:** every "Try the demo" click reset one shared account, so a second visitor could sign the first one out.
- **Fix:** each click creates a private copy, deleted after 6 hours, with at most 100 at once. Visitors can't see each other's changes, and the demo email domain is reserved.

### 6.3 Code quality tools
- ESLint 9 for the frontend and Ruff for the backend, both passing.
- One real bug found and fixed by the linter, on the Progress Photos page.

### 6.4 Deployment setup
- `render.yaml` blueprint for the backend and `frontend/vercel.json` for the frontend.
- Production safety check: the backend refuses to start with a weak secret, a SQLite database, no email sender or no public website address.
- Neon's `postgres://` addresses are converted to the right driver automatically.
- Real visitor IP addresses are read behind Render's proxy, so per-IP rate limits work.
- A friendly "FitAI is waking up" message replaces a technical error while the free server starts.

### 6.5 Improvements after the first review (17 Nov 2026)

| Change | What it does |
|---|---|
| **Choose your training days** | New plans use the weekdays the user picks (e.g. Tue, Thu, Sat). Existing plans have **Change days**, which moves the workouts without regenerating them |
| **Today in the workout planner** | Opens on today's workout. On a rest day it says so and shows the next workout |
| **Landing page first** | The app always opens on the landing page; signed-in users see **Open dashboard** |
| **Safer account deletion** | **Delete permanently** stays locked until the user types DELETE |
| **Engineering review** | All checks re-run; 7 of 11 dependency warnings fixed with safe updates; login redirect accepts only FitAI pages; test warnings removed; docs refreshed |

### 6.6 v2: Snap your meal (24 Nov 2026)

After the 23 Nov demo, the mentor asked for a better version. The first v2 feature removes the biggest pain in food tracking: typing every meal.

1. The user takes or chooses a photo on the Nutrition page; the phone shrinks it to about 1680 px before upload.
2. The backend validates it, strips location data and sends a 1024 px copy to Gemini, which returns each food, its regional names and the grams it can see.
3. FitAI matches every food against its own database and calculates calories and macros. Only unknown foods use the AI's estimate, labelled as such.
4. The user reviews, adjusts grams, unticks anything wrong and adds the rest to a meal. Nothing is saved before that, and the photo is never stored.

---

## 7. Going live

| Step | Service | Result |
|---|---|---|
| 1 | Replaced every key and password shared earlier in chats (Gemini, Neon, JWT secret, Gmail app password) | Old keys useless |
| 2 | **Brevo**: signed up, verified the sender address, created an API key | Email ready |
| 3 | **Render**: deployed the backend from the GitHub blueprint | https://fitai-api-nmtc.onrender.com |
| 4 | **Vercel**: deployed the frontend from the `frontend` folder | https://fitai-app-pink.vercel.app |
| 5 | Connected them by adding the Vercel address to the backend's allowed origins (`CORS_ORIGINS`) | Login works online |

**Problems hit and how they were solved**

| Problem | Cause | Solution |
|---|---|---|
| Gmail email couldn't work on Render | Render's free plan blocks email (SMTP) ports | Added Brevo's web API, which sends over HTTPS |
| Vercel said the name "fitai" was taken | A failed first attempt had created a project | Named the project `fitai-app` |
| "We couldn't send your login code" | The pasted Brevo key ended with an invisible line break | Code now trims every pasted setting; key replaced |
| That error printed the full key in the logs | Network errors included request headers | Keys now show as `[hidden]` in every logged error; the exposed key was deleted and replaced |
| Codes sent but not received | Gmail was holding mail from the brand-new Brevo account | Built a Gmail API backup path; Brevo began delivering in real time once its warm-up period ended, so it stays the live method |
| Food and workout photos missing online | Photos existed only on the Mac, not in Git | Compressed from 14.5 MB to 6.8 MB and added to the repo |

---

## 8. Security

**Accounts and sessions**
- Passwords hashed with bcrypt; login tokens are signed JWTs.
- Email verification at sign-up and a 6-digit code on every login.
- All codes stored as HMAC hashes, never in plain text; 5 attempts, 15-minute expiry, 60-second resend cooldown.
- Changing or resetting a password signs out every other device.
- Per-IP rate limiting on sign-in, codes and the demo.

**Data**
- Every request checks that data belongs to the signed-in user (tested: users can't read each other's data).
- Progress photos stripped of GPS and camera data, served only to their owner.

**Secrets**
- Secrets live only in the Render and Vercel dashboards and in the local `backend/.env`, which Git ignores.
- The whole Git history was scanned: no keys, passwords, `.env` files or database files were ever pushed.
- Keys shared in chats early on were all replaced. The one key printed in logs was deleted and replaced.
- API keys are hidden as `[hidden]` in every logged error, and pasted settings are trimmed.
- The production safety check stops the server from starting with unsafe settings.

---

## 9. Repository, CI and documentation

**Repository:** https://github.com/kunalbhoomaraddi-cpu/fitai (made public after checking the history for secrets)

```
fitai/
├── backend/            FastAPI app + 299 tests
├── frontend/           React app
├── docs/               guides, changelog, screenshots
├── scripts/            dev, test, reset and setup helpers
├── .github/workflows/  automated checks
├── render.yaml         backend deployment
├── docker-compose.yml  single-server option
└── start.sh            one-command local start
```

**Documentation**
- **README:** live link, highlights, screenshots (laptop and phone), architecture diagram, tech stack, how to run it.
- `docs/LOCAL_SETUP.md`, `ENVIRONMENT_CONFIGURATION.md`, `PROJECT_ARCHITECTURE.md`, `API_DOCUMENTATION.md`
- `docs/TESTING_GUIDE.md`, `DEPLOYMENT_GUIDE.md`, `IMAGE_CREDITS.md`, `CHANGELOG.md`

**Automated checks (GitHub Actions):** every push runs Ruff, the 299 backend tests on SQLite and again on PostgreSQL 16, then ESLint, 86 Vitest tests, the TypeScript check and a production build. Each run takes about a minute.

**Commit history (newest first)**

| Commit | Change |
|---|---|
| `3eccc55` | Choose training days; show today and rest days in the workout planner |
| `d156399` | Always open on the landing page |
| `729fdcc` | Ask users to type DELETE before deleting their account |
| `fb82e76` | Add complete project documentation |
| `81f00d1` | Final cleanup: live link, changelog, updated docs, photos in repo |
| `e099518` | Send email codes through the Gmail API (backup path) |
| `e9371bd` | Trim pasted settings and hide keys in error logs |
| `2392f99` | Make test script executable |
| `241e0b1` | Polish repo: new README with screenshots, docs folder, CI, small UI fixes |
| `f418c6d` | Phase 1 updates: time zones, private demo copies, linting, deployment setup |
| `dd25808` | Indian food library and exercise demos |
| `ca0828f` | Progress photos |
| `a582d65` | Forgot password and weekly AI check-in |
| `b983d86` | First version: AI coach, diet and workout planners, email verification |

---

## 10. Testing

| Check | Result |
|---|---|
| Backend tests on SQLite | 299 / 299 passed, no warnings |
| Backend tests on PostgreSQL 16 (same as Neon) | 299 / 299 passed |
| Ruff (backend) and ESLint (frontend) | No problems |
| TypeScript check and production build | Passed |
| Browser tests: login code, forgot password, weekly check-in, progress photos, Indian food, exercise demos, type-DELETE confirmation, landing page, training days | All passed |
| All 13 pages at laptop and phone size (26 screens) | No errors, nothing cut off |
| Mobile audit: every page and dialog at 320, 360 and 390 px with touch | No sideways scrolling, no text box that makes iPhone zoom, tap targets 40–44 px, coach chat fits above the keyboard, rest timer keeps time |
| Live site | Website, backend, database, AI coach, email codes, photos and demos working |

**What the backend tests cover**

| Test file | Covers |
|---|---|
| `test_calculations.py` | BMR, TDEE, deficit and surplus caps, calorie floor, macros, BMI, streak rule |
| `test_api.py` | Sign-up, login, protected pages, profile, dashboard, nutrition (including user isolation), weight, diet and workout generation, coach |
| `test_verification.py`, `test_login_otp.py` | Email and login codes: wrong codes, lockout, single use, resend cooldown, hashing |
| `test_password_reset.py` | Reset flow, unknown emails, limits, other sessions signed out |
| `test_checkins.py` | Weekly score, targets, warnings, AI wording with fallback |
| `test_photos.py` | Upload checks, GPS stripping, thumbnails, owner-only access |
| `test_indian_foods.py`, `test_exercise_demos.py` | Regional names, misspellings, portions; every exercise has a demo |
| `test_meal_photo.py` | Snap your meal: database calculations, AI estimates labelled, photo not stored, failures, daily limit |
| `test_training_days.py` | Plans on chosen weekdays, moving a plan's days, dashboard follows the new days |
| `test_timezone.py` | India just after midnight on a UTC server, saved zone, legacy names |
| `test_demo.py` | Private demo copies, expiry, reserved email domain |
| `test_deploy_config.py` | Production checks, trimming, hidden keys, Brevo and Gmail email |
| `test_ai_provider.py`, `test_real_llm_paths.py` | AI provider choice and a simulated tool-calling round trip |

Run everything locally with `./scripts/test-all.sh`.

---

## 11. Demo script for the screen share

About 10–12 minutes. Open the site a minute early so the free server is awake.

1. **Landing page** (https://fitai-app-pink.vercel.app): the idea in one line, then **Try the demo**, which needs no sign-up.
2. **Dashboard**: goal ring, today's recommendation, charts, streaks.
3. **Coach**: ask "How much protein do I need?" and point out the tool card; the number comes from a calculation, not a guess.
4. **Meal plan**: an Indian meal plan; swap a food, mark a meal eaten.
5. **Workouts**: point out **Today** in the week strip, then **Change days** (pick your own training days). Open a **Demo**, then **Start workout** to show set tracking and the rest timer.
6. **Food log**: **Snap a meal** with a photo of a plate, review the foods and add them; then search "jolada rotti" and add 2 rotis.
7. **Weekly Check-in**: run it and explain the score.
8. **Real account**: log out, log in with your email, and show the 6-digit code arriving.
9. **GitHub**: the README, the green Actions runs, `docs/CHANGELOG.md`.
10. **Close**: the next steps (section 12).

**Likely questions**

| Question | Answer |
|---|---|
| Why doesn't the AI make up numbers? | It calls backend tools that calculate from the user's data; the AI only explains |
| What if Gemini is down? | It falls back to a fallback model, then a rule-based coach that uses the same tools |
| How is data protected? | Hashed passwords and codes, login codes, owner-only data, photos without location data, keys never in Git |
| Why is the first load slow? | The free Render server sleeps after 15 idle minutes; a paid plan removes this |
| Can it handle many users? | Yes for a pilot; section 12 lists what to add before scaling |

---

## 12. Known limits (version 2.0, final)

FitAI is complete and its code is frozen. Done since this list was first written: privacy policy and terms, weekly encrypted database backups with a tested restore, Sentry error monitoring, Vite 8 and React Router 7, an installable phone app with calendar reminders, Hindi and Kannada coach replies, and AI that fails over from Gemini to Groq. What remains is known and accepted for a free, personal-scale app:

| Limit | Why it is acceptable now |
| --- | --- |
| The free API server sleeps when idle; the first visit after a quiet spell can take about 30 s | Free hosting. An outside pinger (cron-job.org, see DEPLOYMENT_GUIDE.md) keeps it awake |
| Gemini refuses requests from the Render Singapore region, so the AI runs on Groq | Groq's free plan answers instead; moving the API to Render's Oregon region would bring Gemini back |
| Login tokens are kept in the browser's storage, and there is no Content-Security-Policy header | Every data route still needs a valid token; security headers and HSTS are in place |
| Database changes use small built-in ALTER steps, not Alembic | Enough for one database and a frozen schema |
| Rate limits are kept in memory on one server | The API runs as a single server |
| Progress photos are stored in the database, not object storage | Photos are resized to WebP and the user base is small |
| Browser (Playwright) suites run on the development machine, not in GitHub Actions | CI runs the 299 backend and 86 frontend tests on every push |
| Free-plan AI limits (Groq: about 1,000 requests a day per model) | Plenty for personal use |

---

## 13. Timeline of the whole project

| When | Milestone |
|---|---|
| 11 Dec 2026 | **Version 2.0, final.** Last full check; the project is sealed and the code frozen |
| 7 Dec 2026 | Every feature checked on a phone; phone screen fixes; pounds in server-written text |
| 4 Dec 2026 | Full audit; AI fails over from Gemini to Groq after Google blocked the server's region |
| 4 Dec 2026 | Batch C: week meal plans with meal prep, training blocks with deloads, interval timer with spoken cues |
| 3 Dec 2026 | Batch B: patterns from your own logs, buddy challenges and leaderboard |
| 3 Dec 2026 | Batch A: own macro targets, repeat foods, better set logging, printable report |
| 3 Dec 2026 | Group 2: muscle map, routines and custom exercises, long-term charts, health measures |
| 27 Nov 2026 | Mobile first; workout buddies; adaptive calories, voice logging, weekly recap; free extras |
| 26 Nov 2026 | Privacy and consent, Sentry, encrypted backups; water, breaks, data export, Hindi and Kannada coach |
| 24 Nov 2026 | v2 begins: Snap your meal |
| 23 Nov 2026 | Demo to mentor; mentor asks for a better version |
| 17 Nov 2026 | Engineering review: all checks re-run, safe dependency updates, login redirect hardened, docs refreshed |
| 17 Nov 2026 | Choose training days; today and rest days in the workout planner (`3eccc55`) |
| 17 Nov 2026 | Landing page opens first (`d156399`); type DELETE to delete an account (`729fdcc`) |
| 13 Nov 2026 | Final cleanup: live link, changelog, photos in repo (`81f00d1`) |
| 13 Nov 2026 | Live on Vercel, Render, Neon and Brevo; key redaction and trimming; Gmail API backup |
| 13 Nov 2026 | Repo polished and made public; GitHub Actions added |
| Nov 2026 | Phase 1: time zones, private demo copies, linting, deployment setup |
| Nov 2026 | Quality audit of the restored dark design on laptop and phone |
| Nov 2026 | Light redesign tried in Figma and code, rejected, original design restored |
| Nov 2026 | Competitor research; Indian food library and exercise demos |
| Nov 2026 | Progress photos |
| Nov 2026 | Forgot password and weekly AI check-in |
| Nov 2026 | Project moved to `~/Developer/FitAI` and pushed to GitHub |
| Nov 2026 | First version built and running locally with Gemini |
