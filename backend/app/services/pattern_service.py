"""Patterns: what your own logs show when they're put side by side.

Each pattern compares two groups of your days (workout vs rest days, weekends vs weekdays, ...) and only appears
when both groups have enough days to mean something. Patterns describe what happened together, not what caused
what. Days with no food logged are left out of food comparisons. Nothing here comes from the AI.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FoodEntry, User
from app.services import fitness_service, macro_service, measure_service, nutrition_service, progress_service
from app.services.muscle_service import sets_done
from app.utils.clock import local_date, local_today

WEEKS = (4, 8, 12)
WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _avg(v: list[float]) -> float:
    return sum(v) / len(v)


def _pattern(key: str, title: str, text: str, tone: str, compare: list[tuple[str, float]], unit: str, tip: str | None = None, focus: int = 1) -> dict:
    """`focus` is the compare item the pattern is about (shown in the tone's colour)."""
    return {"key": key, "title": title, "text": text, "tone": tone, "tip": tip, "unit": unit, "focus": focus,
            "compare": [{"label": label, "value": round(v, 1) if abs(v) < 100 else round(v)} for label, v in compare]}


def build(db: Session, user: User, weeks: int = 8) -> dict:
    weeks = weeks if weeks in WEEKS else 8
    today = local_today()
    start = today - timedelta(days=weeks * 7 - 1)
    t = fitness_service.profile_targets(user.profile)
    days = {date.fromisoformat(d["date"]): d for d in nutrition_service.history(db, user.id, weeks * 7, today) if d["entries"] > 0}
    sessions = [s for s in progress_service.completed_sessions(db, user.id, weeks * 7 + 2) if local_date(s.started_at) >= start]
    trained: dict[date, list] = defaultdict(list)
    for s in sessions:
        trained[local_date(s.started_at)].append(s)
    out, needs = [], []

    # 1. protein on workout days vs rest days
    tp = [d["protein_g"] for k, d in days.items() if k in trained]
    rp = [d["protein_g"] for k, d in days.items() if k not in trained and k < today]
    if len(tp) >= 4 and len(rp) >= 4:
        a, b = _avg(tp), _avg(rp)
        target = t["macros"]["protein_g"]
        low = b < a * 0.9 and b < target * 0.9
        out.append(_pattern("protein_rest_days", "Protein on rest days",
                            f"You average {a:.0f} g of protein on workout days and {b:.0f} g on rest days.",
                            "watch" if low else "good", [("Workout days", a), ("Rest days", b)], "g",
                            "Muscles rebuild on rest days too. Aim for your protein target every day." if low else None))
    else:
        needs.append("food logged on at least 4 workout days and 4 rest days")

    # 2. weekend vs weekday calories
    we = [d["calories"] for k, d in days.items() if k.weekday() >= 5 and k < today]
    wd = [d["calories"] for k, d in days.items() if k.weekday() < 5 and k < today]
    if len(we) >= 3 and len(wd) >= 6:
        a, b = _avg(wd), _avg(we)
        extra = b - a
        if extra > a * 0.12:
            out.append(_pattern("weekends", "Weekends", f"You eat about {extra:,.0f} kcal more a day at weekends ({b:,.0f} vs {a:,.0f}). "
                                f"Over a weekend that's around {extra * 2:,.0f} kcal.", "watch", [("Weekdays", a), ("Weekends", b)], "kcal",
                                "Plan one weekend treat rather than cutting back all week."))
        else:
            out.append(_pattern("weekends", "Weekends", f"Your weekends ({b:,.0f} kcal) look like your weekdays ({a:,.0f} kcal). That consistency helps.",
                                "good", [("Weekdays", a), ("Weekends", b)], "kcal"))
    else:
        needs.append("food logged on at least 3 weekend days")

    # 3. calories in weeks your weight went down vs other weeks
    recs = [r for r in progress_service.weight_records(db, user.id, weeks * 7 + 14) if r.recorded_on >= start - timedelta(days=7)]
    wavg = {date.fromisoformat(w["week_start"]): w["avg_weight_kg"] for w in progress_service.weekly_averages(recs)}
    down, other = [], []
    for wk, avg in wavg.items():
        prev = wavg.get(wk - timedelta(days=7))
        logged = [d["calories"] for k, d in days.items() if wk <= k < wk + timedelta(days=7)]
        if prev is None or len(logged) < 4:
            continue
        (down if avg - prev <= -0.1 else other).append(_avg(logged))
    if len(down) >= 2 and len(other) >= 2:
        a, b = _avg(down), _avg(other)
        out.append(_pattern("weight_weeks", "What your losing weeks look like",
                            f"In weeks your weight went down you averaged {a:,.0f} kcal a day; in the other weeks, {b:,.0f}.",
                            "info", [("Weight went down", a), ("Other weeks", b)], "kcal",
                            f"Your own numbers suggest {a:,.0f} kcal a day works for you." if a < b else None, focus=0))
    else:
        needs.append("about 4 weeks of weigh-ins and food logs")

    # 4. the planned training day you miss most
    plan_days = macro_service.training_weekdays(db, user.id)
    if plan_days:
        rate = {}
        for wd_ in plan_days:
            due = [start + timedelta(days=i) for i in range((today - start).days) if (start + timedelta(days=i)).weekday() == wd_]
            if len(due) >= 3:
                rate[wd_] = (sum(1 for d in due if d in trained), len(due))
        if len(rate) >= 2:
            worst = min(rate, key=lambda k: rate[k][0] / rate[k][1])
            best = max(rate, key=lambda k: rate[k][0] / rate[k][1])
            done, due = rate[worst]
            if done / due < 0.6:
                out.append(_pattern("missed_day", f"{WEEK[worst]}s are hard", f"You trained on {done} of {due} planned {WEEK[worst]}s, "
                                    f"your most missed day. {WEEK[best]}s go best ({rate[best][0]} of {rate[best][1]}).", "watch",
                                    [(WEEK[worst][:3], done / due * 100), (WEEK[best][:3], rate[best][0] / rate[best][1] * 100)], "%",
                                    f"Move the {WEEK[worst]} workout to a day that suits you better (Workouts, Change days).", focus=0))
            else:
                out.append(_pattern("missed_day", "Showing up", f"You trained on most of your planned days; {WEEK[best]}s best of all "
                                    f"({rate[best][0]} of {rate[best][1]}).", "good",
                                    [(WEEK[best][:3], rate[best][0] / rate[best][1] * 100), (WEEK[worst][:3], done / due * 100)], "%", focus=0))
    else:
        needs.append("a workout plan with training days")

    # 5. sleep and training
    sleep = next((m for m in measure_service.list_measures(db, user.id) if "sleep" in m.name.lower()), None)
    if sleep:
        night = {r.recorded_on: r.value for r in measure_service._entries(db, sleep.id, start)}
        good = [sum(sets_done(ex) for s in trained[d] for ex in s.exercises or [] if isinstance(ex, dict)) for d in trained if night.get(d, 0) >= 7]
        short = [sum(sets_done(ex) for s in trained[d] for ex in s.exercises or [] if isinstance(ex, dict)) for d in trained if d in night and night[d] < 7]
        if len(good) >= 3 and len(short) >= 3:
            a, b = _avg(good), _avg(short)
            if abs(a - b) < max(3, b * 0.15):
                out.append(_pattern("sleep", "Sleep and training", f"Your workouts were about the same size after 7+ hours of sleep ({a:.0f} sets) "
                                    f"and after less ({b:.0f} sets).", "info", [("7+ hours", a), ("Under 7", b)], "sets", focus=0))
            else:
                out.append(_pattern("sleep", "Sleep and training", f"Workouts after 7+ hours of sleep averaged {a:.0f} sets; after less sleep, {b:.0f}.",
                                    "good" if a > b else "info", [("7+ hours", a), ("Under 7", b)], "sets",
                                    "A regular bedtime is one of the cheapest ways to train better." if a > b else None, focus=0))

    # 6. protein at breakfast
    bf = defaultdict(float)
    for e in db.scalars(select(FoodEntry).where(FoodEntry.user_id == user.id, FoodEntry.eaten_on >= start, FoodEntry.meal == "breakfast")):
        bf[e.eaten_on] += e.protein_g
    shares = [bf[k] / d["protein_g"] * 100 for k, d in days.items() if k in bf and d["protein_g"] > 0 and k < today]
    if len(shares) >= 5:
        share = _avg(shares)
        avg_g = _avg([bf[k] for k in bf if k < today and k in days])
        if share < 18:
            out.append(_pattern("breakfast", "Breakfast protein", f"Breakfast gives you only {share:.0f}% of the day's protein (about {avg_g:.0f} g).",
                                "watch", [("Breakfast", share), ("Rest of the day", 100 - share)], "%",
                                "Adding 15–20 g at breakfast (eggs, curd, paneer, sprouts or a glass of milk) makes the daily target easier.", focus=0))
        else:
            out.append(_pattern("breakfast", "Breakfast protein", f"Breakfast gives you {share:.0f}% of the day's protein (about {avg_g:.0f} g). A good start.",
                                "good", [("Breakfast", share), ("Rest of the day", 100 - share)], "%", focus=0))

    order = {"watch": 0, "info": 1, "good": 2}
    out.sort(key=lambda p: order[p["tone"]])
    return {"weeks": weeks, "start": start.isoformat(), "end": today.isoformat(), "patterns": out,
            "logged_days": len(days), "workouts": len(sessions), "needs": needs if not out else needs[:2],
            "note": "Patterns show what happened together in your logs, not what caused what."}
