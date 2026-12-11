# FitAI

**An AI fitness coach that checks your real numbers before it answers.**

**Status: complete (version 2.0, December 2026).** The app is finished and in everyday use. No new features are planned; the code is kept as it is, with only security fixes if one is ever needed.

**Live app: [fitai-app-pink.vercel.app](https://fitai-app-pink.vercel.app)** · tap **Try the demo** to use it without signing up.

FitAI turns a person's profile, meals, workouts and weigh-ins into calorie and macro targets, meal plans, training programmes and weekly reviews. The AI coach doesn't guess: it calls backend tools that run deterministic calculations on the user's own data, then explains the result.

[![CI](https://github.com/kunalbhoomaraddi-cpu/fitai/actions/workflows/ci.yml/badge.svg)](https://github.com/kunalbhoomaraddi-cpu/fitai/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688?logo=fastapi&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Tests](https://img.shields.io/badge/tests-299%20passing-C6F36B)

![FitAI dashboard](docs/screenshots/dashboard.webp)

> FitAI gives general fitness and wellness guidance. It is not a medical device and does not diagnose conditions.

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Tests and code quality](#tests-and-code-quality)
- [Project structure](#project-structure)
- [Documentation](#documentation)

## Highlights

- **Grounded AI coach.** Function calling (Gemini, switching to Groq automatically if Gemini refuses or is down) over 12 backend tools (targets, weight trend, meal plans, workouts, food search). Numbers come from Python, not from the model. Without an API key, a clearly labelled rule-based coach uses the same tools.
- **Facts first, wording second.** The weekly check-in computes the score, wins and targets in code; the LLM only writes the sentences, with a rules engine as fallback.
- **Snap your meal.** Photograph a plate and the AI (Gemini, or Groq's vision model as a backup) spots each food and its portion; FitAI's own food database then calculates the calories, so the AI identifies and the code calculates. The photo is never stored.
- **Built for Indian users.** A coach that can reply in Hindi or Kannada, festival and travel breaks that switch to maintenance calories and pause the streak, and about 200 home-style dishes (jolada rotti, girmit, dosa, dal, biryani…) searchable by regional names and common misspellings, logged by household portion: 1 roti, 1 katori, 1 dosa. Dates follow the user's own time zone.
- **Your data is yours.** A privacy policy written for India's DPDP Act, consent at sign-up, one-click *Export my data* (JSON, CSV and photos) and full account deletion.
- **Security taken seriously.** Email verification and a one-time code on every login, codes hashed with HMAC and limited to 5 attempts, password changes sign out every other device, per-IP rate limits, API keys hidden from every logged error, and progress photos stripped of GPS and camera data and visible only to their owner.
- **Production-minded.** 299 tests run on SQLite and PostgreSQL in GitHub Actions, linted with Ruff and ESLint. Production mode refuses to start with unsafe settings. Each demo visitor gets a private sandbox that deletes itself.

## Screenshots

| | |
|---|---|
| ![Landing page](docs/screenshots/landing.webp) | ![AI coach answering with a tool card](docs/screenshots/coach.webp) |
| **Landing page** | **AI coach** with a structured answer |
| ![Workout plan with exercise demos](docs/screenshots/workouts.webp) | ![Nutrition tracker](docs/screenshots/nutrition.webp) |
| **Workout planner** with exercise demos | **Nutrition tracker** |
| ![Weekly AI check-in](docs/screenshots/checkin.webp) | ![Progress tracker](docs/screenshots/progress.webp) |
| **Weekly AI check-in** | **Progress tracker** |

<p align="center">
  <img src="docs/screenshots/mobile-dashboard.webp" width="240" alt="Mobile dashboard">
  <img src="docs/screenshots/mobile-nutrition.webp" width="240" alt="Mobile nutrition tracker">
  <img src="docs/screenshots/mobile-workouts.webp" width="240" alt="Mobile workout planner">
</p>

## Features

| Area | What it does |
|---|---|
| **Accounts** | Registration with consent and email verification, a 6-digit code on every login, forgot password, JWT sessions, Export my data (ZIP), account deletion confirmed by typing DELETE |
| **Onboarding** | Six guided steps (metric or imperial) with a live preview of BMR, TDEE, calorie target and macros |
| **Dashboard** | Goal-progress ring, daily AI recommendation, weekly recap you can share, adaptive calorie target suggestion, weight, calorie and protein charts, water tracker, quick weigh-in, streaks with earned freezes, travel and festival breaks, challenges and achievements |
| **AI coach** | Persistent conversations, tool calling, structured answer cards (macros, weight trend, workouts, foods), suggested prompts, replies in English, Hindi or Kannada |
| **Diet planner** | 3–5 meal plans matched to calories, macros, diet type, restrictions and budget; swap foods, regenerate meals, mark meals eaten; whole-week plans (variety or meal prep) with a prep guide and a week grocery list |
| **Workout planner** | Push/Pull/Legs, Upper/Lower, Full Body, beginner, muscle-building, fat-loss and custom splits on the weekdays you choose; today's workout or a rest-day note; start-and-finish photo demos for 62 of 63 exercises; guided sessions with set tracking, a rest timer, auto-progression targets and mid-workout exercise swaps; 4, 6 or 8 week training blocks with deload weeks; an interval, HIIT and yoga timer with spoken cues; a no-equipment Hotel-room workout for travel |
| **Nutrition tracker** | **Snap a meal** (photo → foods, portions and calories to review), **Say it** (speak or type a meal in English, Hindi or Kannada), Open Food Facts search with an offline reference database, the Indian food library, custom foods, 14-day history |
| **Progress** | Weekly recap (shareable image), weight and body measurements, weekly averages, a 4-week regression trend, plateau detection, milestones |
| **Free extras** | Warm-up and plate calculator in every loaded lift, *Fill your protein gap* suggestions from everyday foods, an intermittent fasting timer, a grocery list from your meal plan (raw amounts, share to WhatsApp), and an extra ghee/oil question after photo or spoken logging |
| **Muscle map** | Front and back body map of sets per muscle this week against a weekly target, and how recovered each muscle is, from the sets you logged |
| **Routines** | Build your own workouts from the library and your own exercises (weight, reps or time), start them any day, or save any finished workout as a routine |
| **Long-term progress** | Weight, lift and training-volume charts over 3 months to all time, plus health measures you choose to track (resting heart rate, sleep, steps, blood sugar or your own) |
| **Your targets** | Set your own protein, carbs and fat in grams, and lower carbs on rest days (training days get them back, so the weekly total stays the same) |
| **Repeat foods** | Foods you have every day (morning chai, a protein shake) log themselves on the days you pick |
| **Better set logging** | Mark warm-up, drop and to-failure sets, rate each set's effort (RPE), keep a note per exercise, and pair exercises as supersets |
| **Printable report** | A one-page summary of the last 4, 8 or 12 weeks (weight, food, training, measurements) to save as a PDF for a doctor, dietitian or coach |
| **Workout buddies** | Pair with friends by invite code to see each other's workout days and streak (never food or weight), send a daily nudge, see a weekly leaderboard, and run 1–4 week challenges on workouts, sets or minutes; sharing can be switched off |
| **Patterns** | What your own logs show side by side: protein on rest days, weekends vs weekdays, calories in weeks you lost weight, your most-missed training day, sleep vs training, breakfast protein, each with a tip |
| **Progress photos** | Private front, side and back photos with a timeline and a before/after comparison slider |
| **Weekly check-in** | 0–100 consistency score from workouts, logging days, protein days and weight change, with next week's targets |
| **Mobile first** | Built for phones: 16 px inputs (no iPhone zoom), 40–44 px tap targets, notch-safe header and sheets, a coach chat that stays above the keyboard, installable as a home-screen app |
| **Appearance** | Dark by default, with an optional light theme or *Match device* in Settings |
| **Demo mode** | One click gives a private copy of a 9-week sample account, deleted after 6 hours |

## How it works

```mermaid
flowchart LR
  UI["React app<br/>(TypeScript, Tailwind)"] -- "JWT + X-Timezone" --> API["FastAPI routers"]
  API --> SVC["Services<br/>BMR/TDEE, meal engine,<br/>workout programming, trends"]
  API --> AGENT["AI agent loop"]
  AGENT -- "function calls" --> TOOLS["Tool registry<br/>(12 tools)"]
  TOOLS --> SVC
  AGENT --> LLM["Gemini<br/>(Groq or rule-based fallback)"]
  SVC --> DB[("PostgreSQL / SQLite<br/>SQLAlchemy 2")]
  SVC --> EXT["Open Food Facts · wger"]
  API --> MAIL["Email codes<br/>(Brevo, Gmail API or SMTP)"]
```

The browser never holds an API key. Every AI answer that contains a number is produced by a tool call into the same services the rest of the app uses, so the coach and the dashboard always agree. More detail is in [docs/PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md).

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, Recharts, React Router 6 |
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, PyJWT, bcrypt, Pillow, httpx |
| Database | PostgreSQL on Neon (production), SQLite (local development) |
| AI | Google Gemini REST API with function calling; Groq (`gpt-oss-120b`, with a vision model for photos) takes over automatically when Gemini fails, then a rule-based engine |
| Data | Open Food Facts, wger, free-exercise-db (public domain) |
| Quality | pytest, Ruff, ESLint, GitHub Actions |
| Deployment | Render (`render.yaml`), Vercel (`frontend/vercel.json`), Docker Compose |

## Run it locally

You need Python 3.10+ and Node.js 18+ (`brew install python@3.12 node` on macOS).

```bash
git clone https://github.com/kunalbhoomaraddi-cpu/fitai.git
cd fitai
./start.sh
```

Open **http://localhost:5173** and click **Try the demo**, or create an account. On first run, `start.sh` creates `backend/.env` with a random secret. Add a free [Gemini key](https://aistudio.google.com/apikey) there to switch the coach from demo mode to Gemini. Without email settings, login codes are printed in the terminal.

Full instructions: [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) · every setting: [docs/ENVIRONMENT_CONFIGURATION.md](docs/ENVIRONMENT_CONFIGURATION.md)

## Tests and code quality

```bash
./scripts/test-all.sh
```

This runs the same checks as CI: Ruff and 299 pytest tests for the backend, and ESLint, 86 Vitest tests, strict TypeScript and a production build for the frontend. See [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md) for what each test file covers.

## Project structure

```
fitai/
├── backend/
│   ├── app/
│   │   ├── routers/     HTTP endpoints: auth, coach, diet, workouts, nutrition, progress, photos, check-ins…
│   │   ├── services/    business logic: calculations, meal engine, workout programming, trends, email
│   │   ├── ai/          provider abstraction (Gemini, Groq, mock), prompts, agent loop
│   │   ├── tools/       functions the AI coach can call
│   │   ├── models/      SQLAlchemy tables
│   │   ├── schemas/     Pydantic request and response models
│   │   ├── data/        foods, Indian dishes, meal templates, exercise library, quotes
│   │   └── utils/       time zones, rate limiting, HTTP helpers
│   ├── tests/           299 pytest tests
│   └── requirements.txt · requirements-dev.txt · ruff.toml
├── frontend/
│   ├── src/             pages, components, layouts, hooks, services, context
│   ├── public/images/   original artwork and exercise demo frames
│   └── package.json · eslint.config.js · vercel.json
├── docs/                guides and screenshots
├── scripts/             dev, test and reset helpers
├── .github/workflows/   CI
├── render.yaml          backend deployment blueprint
├── docker-compose.yml
└── start.sh             one-command local start
```

## Documentation

| Guide | What's inside |
|---|---|
| [Local setup](docs/LOCAL_SETUP.md) | Installing, running and troubleshooting |
| [Environment configuration](docs/ENVIRONMENT_CONFIGURATION.md) | Every setting and where keys go |
| [Architecture](docs/PROJECT_ARCHITECTURE.md) | System diagram, AI tool calling, database design, security |
| [API reference](docs/API_DOCUMENTATION.md) | All endpoints (interactive docs at `/docs` when running) |
| [Testing](docs/TESTING_GUIDE.md) | Running tests and what they cover |
| [Deployment](docs/DEPLOYMENT_GUIDE.md) | Neon, Render, Vercel and Docker |
| [Image credits](docs/IMAGE_CREDITS.md) | Licences for artwork and photos |
| [Project documentation](docs/PROJECT_DOCUMENTATION.md) | The whole project start to finish: decisions, problems solved, demo script |
| [Changelog](docs/CHANGELOG.md) | What was built, phase by phase |

## Author

Built by **Kunal** ([@kunalbhoomaraddi-cpu](https://github.com/kunalbhoomaraddi-cpu)).
