"""A printable summary of the last 4, 8 or 12 weeks, to keep or show a doctor, dietitian or coach.

Every number comes from what was logged; nothing is estimated by the AI. Days with no food logged are left out of
the food averages (an empty day isn't a day of eating nothing).
"""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import BodyMeasurement, Fast, User, WaterLog
from app.services import fitness_service, lift_service, measure_service, nutrition_service, progress_service
from app.services.muscle_service import sets_done
from app.utils.clock import local_date, local_today

WEEKS = (4, 8, 12)
MEAS = [("waist_cm", "Waist"), ("chest_cm", "Chest"), ("hips_cm", "Hips"), ("arm_cm", "Arm"), ("thigh_cm", "Thigh")]


def _avg(v: list[float], nd: int = 0) -> float | None:
    return round(sum(v) / len(v), nd) if v else None


def build(db: Session, user: User, weeks: int = 4) -> dict:
    weeks = weeks if weeks in WEEKS else 4
    end = local_today()
    start = end - timedelta(days=weeks * 7 - 1)
    p = user.profile
    t = fitness_service.profile_targets(p)

    # weight
    recs = [r for r in progress_service.weight_records(db, user.id, weeks * 7 + 7) if start <= r.recorded_on <= end]
    weekly = progress_service.weekly_averages(recs)
    weight = {"points": [{"date": r.recorded_on.isoformat(), "kg": r.weight_kg} for r in recs], "weekly": weekly,
              "first": recs[0].weight_kg if recs else None, "last": recs[-1].weight_kg if recs else None,
              "change": round(weekly[-1]["avg_weight_kg"] - weekly[0]["avg_weight_kg"], 1) if len(weekly) >= 2 else None,
              "weigh_ins": len(recs)}

    # food
    days = [d for d in nutrition_service.history(db, user.id, weeks * 7, end) if d["entries"] > 0]
    pt, ct = t["macros"]["protein_g"], t["calories"]["calorie_target"]
    food = {"days_logged": len(days), "days_total": weeks * 7,
            "calories": _avg([d["calories"] for d in days]), "protein_g": _avg([d["protein_g"] for d in days]),
            "carbs_g": _avg([d["carbs_g"] for d in days]), "fat_g": _avg([d["fat_g"] for d in days]),
            "protein_days": sum(1 for d in days if d["protein_g"] >= pt * 0.9),
            "calorie_days": sum(1 for d in days if abs(d["calories"] - ct) <= ct * 0.1),
            "targets": {"calories": ct, "protein_g": pt, "carbs_g": t["macros"]["carbs_g"], "fat_g": t["macros"]["fat_g"]}}

    # training
    sessions = [s for s in progress_service.completed_sessions(db, user.id, weeks * 7 + 2) if start <= local_date(s.started_at) <= end]
    sets = sum(sets_done(ex) for s in sessions for ex in s.exercises or [] if isinstance(ex, dict))
    volume = sum((st.get("kg") or 0) * (st.get("reps") or 0) for s in sessions for ex in s.exercises or [] if isinstance(ex, dict)
                 for st in ex.get("set_log") or [] if isinstance(st, dict) and st.get("done") and st.get("kind") != "warmup"
                 and isinstance(st.get("kg"), (int, float)) and isinstance(st.get("reps"), (int, float)))
    lifts = []
    for lift in lift_service.lift_progress(db, user.id, weeks)[:6]:
        pts = [x for x in lift["points"] if start.isoformat() <= x["date"] <= end.isoformat()]
        if not pts:
            continue
        lifts.append({"name": lift["name"], "kind": lift["kind"], "unit": lift["unit"], "first": pts[0]["value"], "last": pts[-1]["value"],
                      "best_label": max(pts, key=lambda x: x["value"])["label"], "prs": sum(1 for x in pts if x["pr"]), "sessions": len(pts)})
    training = {"workouts": len(sessions), "per_week": round(len(sessions) / weeks, 1),
                "minutes": sum(s.duration_minutes or 0 for s in sessions), "sets": sets, "volume_kg": round(volume), "lifts": lifts}

    # body measurements
    ms = list(db.scalars(select(BodyMeasurement).where(BodyMeasurement.user_id == user.id, BodyMeasurement.recorded_on >= start,
                                                        BodyMeasurement.recorded_on <= end).order_by(BodyMeasurement.recorded_on)))
    body = []
    for key, label in MEAS:
        vals = [(m.recorded_on, getattr(m, key)) for m in ms if getattr(m, key) is not None]
        if vals:
            body.append({"name": label, "first": vals[0][1], "last": vals[-1][1], "change": round(vals[-1][1] - vals[0][1], 1)})

    # health measures
    health = []
    for m in measure_service.list_measures(db, user.id):
        rows = [r for r in measure_service._entries(db, m.id, start) if r.recorded_on <= end]
        if rows:
            vals = [r.value for r in rows]
            health.append({"name": m.name, "unit": m.unit, "readings": len(rows), "first": rows[0].value, "last": rows[-1].value,
                           "average": round(sum(vals) / len(vals), 1), "low": min(vals), "high": max(vals)})

    # water and fasting
    water = [w.ml for w in db.scalars(select(WaterLog).where(WaterLog.user_id == user.id, WaterLog.logged_on >= start, WaterLog.logged_on <= end)) if w.ml > 0]
    fasts = [f for f in db.scalars(select(Fast).where(Fast.user_id == user.id, Fast.ended_at.is_not(None))) if start <= local_date(f.started_at) <= end]
    fast_hours = [(f.ended_at - f.started_at).total_seconds() / 3600 for f in fasts]

    return {
        "weeks": weeks, "start": start.isoformat(), "end": end.isoformat(),
        "person": {"name": user.full_name, "age": p.age, "gender": p.gender, "height_cm": p.height_cm, "goal": p.goal,
                   "target_weight_kg": p.target_weight_kg, "diet": p.diet_preference, "experience": p.experience},
        "weight": weight, "food": food, "training": training, "body": body, "health": health,
        "water": {"days": len(water), "average_ml": _avg(water)},
        "fasting": {"fasts": len(fasts), "average_hours": _avg(fast_hours, 1)},
        "note": "Numbers come from what was logged in FitAI. Calorie and protein figures are estimates based on food "
                "database values. This report is for personal tracking and is not a medical document.",
    }
