"""Sets per muscle and recovery, from the sets people actually logged.

How a workout counts:
- each finished set counts as 1 set for the exercise's main muscle and half a set for each helper muscle
  (bench press: 1 for chest, 0.5 for triceps and 0.5 for shoulders);
- a ticked-off exercise with no sets logged counts its planned number of sets;
- only finished workouts count.

Weekly targets follow the common guideline of roughly 10–20 hard sets per muscle a week for building muscle,
a little lower for beginners. Recovery uses simple rules of thumb: about 72 hours for big muscle groups after a
proper session, 48 hours for smaller ones. These are guides, not measurements; soreness and sleep matter too.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.data.exercises import EXERCISES
from app.models._mixins import utcnow
from app.services.progress_service import completed_sessions
from app.utils.clock import local_date, local_today

MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"]
BIG = {"chest", "back", "quads", "hamstrings", "glutes"}
RECOVERY_HOURS = {m: 72 if m in BIG else 48 for m in MUSCLES}
TARGETS = {"beginner": (6, 15), "intermediate": (10, 20), "advanced": (12, 22)}
HARD_SESSION = 3  # sets in one workout before a muscle needs its full recovery time
_LIB = {e["id"]: e for e in EXERCISES}


def _muscles_of(ex: dict) -> tuple[str | None, list[str]]:
    lib = _LIB.get(str(ex.get("exercise_id") or ""))
    main = ex.get("muscle") or (lib and lib["muscle"])
    helpers = ex.get("secondary") if isinstance(ex.get("secondary"), list) else (lib["secondary"] if lib else [])
    return main, [h for h in helpers if h in MUSCLES and h != main]


def sets_done(ex: dict) -> int:
    log = ex.get("set_log")
    if isinstance(log, list) and log:
        return sum(1 for s in log if isinstance(s, dict) and s.get("done") and s.get("kind") != "warmup")
    if ex.get("completed"):
        n = ex.get("sets_done") or ex.get("sets") or 0
        return int(n) if isinstance(n, (int, float)) and 0 < n <= 20 else 0
    return 0


def session_load(exercises: list[dict]) -> dict[str, float]:
    """Sets per muscle in one workout."""
    load: dict[str, float] = {}
    for ex in exercises or []:
        if not isinstance(ex, dict):
            continue
        n = sets_done(ex)
        main, helpers = _muscles_of(ex)
        if not n or main not in MUSCLES:
            continue
        load[main] = load.get(main, 0) + n
        for h in helpers:
            load[h] = load.get(h, 0) + n * 0.5
    return load


def _status(sets: float, lo: int, hi: int) -> str:
    if sets == 0:
        return "none"
    return "low" if sets < lo else "high" if sets > hi else "good"


def muscle_map(db: Session, user_id: int, experience: str = "intermediate", now: datetime | None = None) -> dict:
    now = now or utcnow()
    today = local_today()
    start = today - timedelta(days=6)
    lo, hi = TARGETS.get(experience, TARGETS["intermediate"])
    week: dict[str, float] = {m: 0.0 for m in MUSCLES}
    last: dict[str, tuple[datetime, float]] = {}  # last workout that worked the muscle properly, and how hard
    for s in completed_sessions(db, user_id, days=21):
        load = session_load(s.exercises)
        if not load:
            continue
        ended = s.completed_at or s.started_at
        in_week = local_date(s.started_at) >= start
        for m, n in load.items():
            if in_week:
                week[m] += n
            if n >= 1 and (m not in last or ended >= last[m][0]):
                last[m] = (ended, n)

    out = []
    for m in MUSCLES:
        entry = {"muscle": m, "sets": round(week[m] * 2) / 2, "target_low": lo, "target_high": hi,
                 "status": _status(week[m], lo, hi), "last_trained": None, "hours_since": None,
                 "recovery": "fresh", "ready_at": None}
        if m in last:
            ended, n = last[m]
            # A light touch (1–2 sets) needs about half the time a full session does.
            need = RECOVERY_HOURS[m] * (1 if n >= HARD_SESSION else 0.5)
            since = max(0.0, (now - ended).total_seconds() / 3600)
            entry["last_trained"] = local_date(ended).isoformat()
            entry["hours_since"] = round(since)
            if since < need:
                entry["recovery"] = "recovering"
                entry["ready_at"] = (ended + timedelta(hours=need)).isoformat(timespec="minutes") + "Z"
            else:
                entry["recovery"] = "ready"
        out.append(entry)

    trained = [e for e in out if e["sets"] > 0]
    return {"start": start.isoformat(), "end": today.isoformat(), "experience": experience, "muscles": out,
            "total_sets": sum(e["sets"] for e in out),
            "summary": _summary(out, trained)}


def _summary(out: list[dict], trained: list[dict]) -> str:
    if not trained:
        return "No workouts logged in the last 7 days. Finish a workout and the map fills in."
    low = [e["muscle"] for e in out if e["status"] in ("low", "none") and e["muscle"] != "core"]
    high = [e["muscle"] for e in out if e["status"] == "high"]
    parts = []
    if low:
        more = f" and {len(low) - 3} more" if len(low) > 4 else ""
        parts.append(f"Under the weekly target: {', '.join(low[:3] if more else low)}{more}.")
    if high:
        parts.append(f"Above it: {', '.join(high)}; more isn't always better.")
    if not parts:
        parts.append("Every muscle group is in its weekly target range.")
    return " ".join(parts)


def weekly_training(db: Session, user_id: int, weeks: int = 26) -> list[dict]:
    """Week by week (Monday start): workouts, sets, weight moved, and sets per muscle. For the long-range charts."""
    today = local_today()
    first = today - timedelta(days=today.weekday()) - timedelta(weeks=weeks - 1)
    rows: dict = {first + timedelta(weeks=i): {"workouts": 0, "sets": 0, "volume_kg": 0.0, "muscles": {}} for i in range(weeks)}
    for s in completed_sessions(db, user_id, days=weeks * 7 + 7):
        d = local_date(s.started_at)
        wk = d - timedelta(days=d.weekday())
        if wk not in rows:
            continue
        r = rows[wk]
        r["workouts"] += 1
        for ex in s.exercises or []:
            if not isinstance(ex, dict):
                continue
            r["sets"] += sets_done(ex)
            for st in ex.get("set_log") or []:
                if isinstance(st, dict) and st.get("done") and st.get("kind") != "warmup" and isinstance(st.get("kg"), (int, float)) and isinstance(st.get("reps"), (int, float)):
                    if 0 < st["kg"] <= 1000 and 0 < st["reps"] <= 1000:
                        r["volume_kg"] += st["kg"] * st["reps"]
        for m, n in session_load(s.exercises).items():
            r["muscles"][m] = r["muscles"].get(m, 0) + n
    return [{"week_start": wk.isoformat(), "workouts": r["workouts"], "sets": r["sets"], "volume_kg": round(r["volume_kg"]),
             "muscles": {m: round(n * 2) / 2 for m, n in r["muscles"].items()}} for wk, r in sorted(rows.items())]
