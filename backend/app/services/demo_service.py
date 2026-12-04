"""Demo mode: a clearly-labelled sample account with realistic sample data so every screen
is demonstrable without API keys. Data is synthetic and flagged (`users.is_demo`).

Every "Try the demo" click gets its OWN throwaway copy, so visitors never see each other's
changes and one visitor can't sign another out. Copies are deleted after DEMO_TTL_HOURS, and at
most DEMO_MAX_ACCOUNTS live at once (oldest go first)."""
import random
import re
import secrets
from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    BodyMeasurement,
    CustomExercise,
    DietPlan,
    FitnessProfile,
    FoodEntry,
    HealthMeasure,
    MeasureEntry,
    RepeatFood,
    Routine,
    User,
    WaterLog,
    WeightRecord,
    WorkoutPlan,
    WorkoutSession,
)
from app.models._mixins import utcnow
from app.services import fitness_service, nutrition_service, progress_service, workout_service
from app.services.auth_service import hash_password
from app.utils.clock import local_today

DEMO_DOMAIN = "demo.fitai.app"  # reserved: real users can't register with it
LEGACY_DEMO_EMAIL = "demo@fitai.app"


def is_demo_email(email: str) -> bool:
    e = email.lower().strip()
    return e.endswith("@" + DEMO_DOMAIN) or e == LEGACY_DEMO_EMAIL


def purge_expired_demos(db: Session, keep_newest: int | None = None) -> int:
    """Delete demo copies older than the TTL, and the oldest ones beyond the cap."""
    st = get_settings()
    cutoff = utcnow() - timedelta(hours=st.demo_ttl_hours)
    ids = list(db.scalars(select(User.id).where(User.is_demo.is_(True), User.created_at < cutoff)))
    cap = st.demo_max_accounts if keep_newest is None else keep_newest
    live = list(db.scalars(select(User.id).where(User.is_demo.is_(True), User.created_at >= cutoff)
                           .order_by(User.created_at.desc(), User.id.desc())))
    ids += live[cap:]
    if ids:
        # ORM delete so relationship cascades run on every database (SQLite needs this too)
        for u in db.scalars(select(User).where(User.id.in_(ids))):
            db.delete(u)
        db.commit()
    return len(ids)


def create_or_reset_demo(db: Session) -> User:
    """Kept for compatibility: always returns a fresh, private demo copy."""
    return create_demo(db)


def create_demo(db: Session) -> User:
    purge_expired_demos(db, keep_newest=max(get_settings().demo_max_accounts - 1, 0))
    rng = random.Random(42)  # same sample story for every visitor
    email = f"visitor-{secrets.token_hex(6)}@{DEMO_DOMAIN}"
    user = User(email=email, full_name="Alex Morgan", hashed_password=hash_password(secrets.token_urlsafe(24)),
                is_demo=True, email_verified=True, onboarding_complete=True)
    db.add(user)
    db.flush()
    today = local_today()
    start_w, days_back = 84.6, 63
    prof = FitnessProfile(user_id=user.id, age=29, gender="male", height_cm=178, current_weight_kg=start_w,
                          start_weight_kg=start_w, target_weight_kg=76.0, activity_level="moderate",
                          experience="intermediate", goal="weight_loss", diet_preference="eggetarian",
                          food_restrictions=[], workout_days_per_week=4, workout_minutes=50,
                          equipment=["dumbbells", "barbell", "bench", "machines", "cables", "pullup_bar"],
                          unit_system="metric")
    db.add(prof)
    db.flush()
    # weight: ~0.45 kg/week down with water noise, small plateau-free trend; weigh-ins ~4x/week
    w = start_w
    for i in range(days_back, -1, -1):
        d = today - timedelta(days=i)
        w -= 0.064
        if i == days_back or rng.random() < 0.6:
            db.add(WeightRecord(user_id=user.id, recorded_on=d, weight_kg=round(w + rng.uniform(-0.45, 0.45), 1)))
    for k, i in enumerate(range(days_back, -1, -14)):
        db.add(BodyMeasurement(user_id=user.id, recorded_on=today - timedelta(days=i), waist_cm=round(92 - k * 0.8, 1),
                               chest_cm=round(103 - k * 0.3, 1), hips_cm=round(100 - k * 0.5, 1), arm_cm=35.5, thigh_cm=round(58 - k * 0.3, 1)))
    # workouts: 3–4/week for 9 weeks with a current streak
    plan_data = workout_service.generate_plan("weight_loss", "intermediate", 4, prof.equipment, 50, seed=7)
    wp = WorkoutPlan(user_id=user.id, title=f"{plan_data['split_name']} · 4 days/week", split=plan_data["split"],
                     inputs={"goal": "weight_loss", "experience": "intermediate", "days_per_week": 4, "equipment": prof.equipment,
                             "duration_minutes": 50, "split": "auto", "target_muscles": [], "recovery": "standard",
                             "rest_days": plan_data["rest_days"], "recovery_note": plan_data["recovery_note"],
                             # a 6-week block in its second week
                             "program": {"weeks": 6, "start_on": (today - timedelta(days=9)).isoformat(), "deload_weeks": [6]}},
                     days=plan_data["days"], generated_by="fitai_engine (demo)", is_saved=True,
                     coach_note="Sample plan for the demo account: an upper/lower split that balances strength work with recovery while in a calorie deficit.")
    db.add(wp)
    db.flush()
    sched = {0, 1, 3, 4}
    for i in range(days_back, 0, -1):
        d = today - timedelta(days=i)
        recent = i <= 14
        if d.weekday() in sched and (recent or rng.random() < 0.85):
            day = plan_data["days"][[0, 1, 3, 4].index(d.weekday())]
            started = datetime.combine(d, time(18, rng.randint(0, 40)))
            dur = rng.randint(42, 58)
            ex = [{**e, "completed": True, "sets_done": e["sets"], "set_log": _demo_sets(e, days_back - i, rng)} for e in day["exercises"]]
            db.add(WorkoutSession(user_id=user.id, plan_id=wp.id, name=day["name"], started_at=started,
                                  completed_at=started + timedelta(minutes=dur), duration_minutes=dur, exercises=ex, status="completed"))
    # nutrition: last 13 days + partial today
    targets = fitness_service.profile_targets(prof)
    t = {"calorie_target": targets["calories"]["calorie_target"], **{k: targets["macros"][k] for k in ("protein_g", "carbs_g", "fat_g")}}
    for i in range(13, -1, -1):
        d = today - timedelta(days=i)
        if i > 0 and rng.random() < 0.12:
            continue
        meals = nutrition_service.generate_reference_plan(t, "eggetarian", [], 4, "medium", seed=i * 3 + 1)
        if i == 0:
            meals = meals[:2]
        for m in meals:
            jitter = rng.uniform(0.88, 1.1)
            tt = m["totals"]
            db.add(FoodEntry(user_id=user.id, eaten_on=d, meal=m["meal_type"], name=m["name"],
                             quantity_g=round(sum(x["grams"] for x in m["items"]) * jitter),
                             calories=round(tt["calories"] * jitter), protein_g=round(tt["protein_g"] * jitter, 1),
                             carbs_g=round(tt["carbs_g"] * jitter, 1), fat_g=round(tt["fat_g"] * jitter, 1), source="reference"))
    plan_meals = nutrition_service.generate_reference_plan(t, "eggetarian", [], 4, "medium", seed=99)
    db.add(DietPlan(user_id=user.id, title=f"Eggetarian plan · {t['calorie_target']} kcal", plan_date=today, targets=t,
                    preferences={"diet": "eggetarian", "restrictions": [], "budget": "medium", "meals_per_day": 4},
                    meals=plan_meals, generated_by="reference_engine (demo)", is_saved=True,
                    coach_note="Sample plan for the demo account, scaled to the calorie target with reference nutrition values."))
    db.flush()
    latest = db.scalar(select(WeightRecord).where(WeightRecord.user_id == user.id).order_by(WeightRecord.recorded_on.desc()))
    prof.current_weight_kg = latest.weight_kg
    for back, ml in ((0, 1250), (1, 2750), (2, 2250)):  # a few days of water, today partly done
        db.add(WaterLog(user_id=user.id, logged_on=today - timedelta(days=back), ml=ml))
    _demo_extras(db, user.id, today, days_back, rng)
    db.commit()
    db.refresh(user)
    progress_service.evaluate_achievements(db, user)
    return user

# Starting loads for the demo's set history; bodyweight moves log reps only. Loads creep up over the weeks.
_DEMO_KG = {"barbell": 40.0, "dumbbells": 12.0, "cables": 25.0, "machines": 35.0, "kettlebell": 12.0}


def _demo_sets(ex: dict, week_day: int, rng) -> list[dict]:
    equip = next((e for e in ex.get("equipment", []) if e in _DEMO_KG), None)
    base = _DEMO_KG.get(equip) if equip else None
    kg = None if base is None else round((base + 2.5 * (week_day // 14)) * 2) / 2
    m = re.search(r"\d+", str(ex.get("reps", "10")))  # "8–12" (en dash) -> 8
    lo = int(m.group()) if m else 10
    return [{"kg": kg, "reps": lo + rng.randint(0, 2), "done": True} for _ in range(int(ex.get("sets", 3)))]


def _demo_extras(db: Session, user_id: int, today, days_back: int, rng) -> None:
    """One custom exercise, one routine and two tracked measures, so those screens aren't empty in the demo."""
    c = CustomExercise(user_id=user_id, name="Landmine Press", muscle="shoulders", secondary=["chest", "triceps"],
                       kind="weighted", equipment=["barbell"], notes="Wedge one end of a barbell in a corner. Press the other end up and forward with one hand.")
    db.add(c)
    db.flush()
    db.add(Routine(user_id=user_id, name="Push day (short)", last_used_at=None, exercises=[
        {"exercise_id": "bench_press", "name": "Barbell Bench Press", "muscle": "chest", "secondary": ["triceps", "shoulders"], "custom": False, "timed": False, "sets": 4, "reps": "6–8", "rest_seconds": 120},
        {"exercise_id": f"c{c.id}", "name": c.name, "muscle": "shoulders", "secondary": ["chest", "triceps"], "custom": True, "timed": False, "sets": 3, "reps": "8–10", "rest_seconds": 90},
        {"exercise_id": "lateral_raise", "name": "Lateral Raise", "muscle": "shoulders", "secondary": [], "custom": False, "timed": False, "sets": 3, "reps": "12–15", "rest_seconds": 60},
        {"exercise_id": "tricep_pushdown", "name": "Triceps Pushdown", "muscle": "triceps", "secondary": [], "custom": False, "timed": False, "sets": 3, "reps": "10–12", "rest_seconds": 60},
    ]))
    # Morning chai repeats every day (today's cup is added when the app opens)
    db.add(RepeatFood(user_id=user_id, meal="breakfast", name="Masala chai (with milk and sugar)", quantity_g=150, calories=95,
                      protein_g=3.2, carbs_g=13.5, fat_g=3.3, weekdays=list(range(7)), start_on=today, active=True))
    hr = HealthMeasure(user_id=user_id, name="Resting heart rate", unit="bpm", better="down")
    sleep = HealthMeasure(user_id=user_id, name="Sleep", unit="h", better="up")
    db.add_all([hr, sleep])
    db.flush()
    for i in range(days_back, -1, -1):
        d = today - timedelta(days=i)
        if i % 3 == 0:  # resting heart rate drifts down as fitness improves
            db.add(MeasureEntry(measure_id=hr.id, user_id=user_id, recorded_on=d, value=round(68 - (days_back - i) * 0.09 + rng.uniform(-1.5, 1.5))))
        if rng.random() < 0.7:
            db.add(MeasureEntry(measure_id=sleep.id, user_id=user_id, recorded_on=d, value=round(rng.uniform(6.0, 8.0) * 4) / 4))
