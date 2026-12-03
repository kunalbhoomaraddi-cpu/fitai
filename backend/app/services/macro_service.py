"""Your own calorie and macro targets, and lower-carb rest days.

- Custom targets: protein, carbs and fat in grams; calories follow (4 / 4 / 9 kcal per gram). They replace the
  calculated targets (and the adaptive suggestion) until switched off.
- Rest-day carbs: on days without training, carbs drop by a percentage and training days get the difference back,
  so the weekly total stays the same (a simple form of carb cycling). Training days are the weekdays in your
  workout plan, plus any day you finish a workout.
During a travel or festival break neither applies: break mode means maintenance, as calculated.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WorkoutPlan, WorkoutSession
from app.utils.clock import local_date

WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MIN_KCAL = 1200       # custom targets below this are refused: too low to be safe without medical supervision
MAX_REST_PCT = 40
MIN_CARBS = 50


class MacroError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


def clean(custom: dict | None, rest_pct: int) -> dict | None:
    """Validate a macro plan. Returns None when nothing is customised (back to calculated targets)."""
    out: dict = {"custom": None, "rest_day_carbs_pct": 0}
    if custom:
        p, c, f = (round(float(custom.get(k) or 0)) for k in ("protein_g", "carbs_g", "fat_g"))
        if not (40 <= p <= 400 and 20 <= c <= 900 and 20 <= f <= 300):
            raise MacroError("Protein 40–400 g, carbs 20–900 g and fat 20–300 g a day.")
        kcal = p * 4 + c * 4 + f * 9
        if kcal < MIN_KCAL:
            raise MacroError(f"That's {kcal} kcal a day. FitAI won't set targets under {MIN_KCAL} kcal; "
                             "eating less than that is best done with a doctor or dietitian.")
        out["custom"] = {"protein_g": p, "carbs_g": c, "fat_g": f}
    if not 0 <= rest_pct <= MAX_REST_PCT:
        raise MacroError(f"Rest-day carbs can drop by up to {MAX_REST_PCT}%.")
    out["rest_day_carbs_pct"] = int(rest_pct)
    return out if out["custom"] or out["rest_day_carbs_pct"] else None


def training_weekdays(db: Session, user_id: int) -> list[int]:
    """Weekdays (0 = Monday) your current workout plan trains on."""
    plan = db.scalar(select(WorkoutPlan).where(WorkoutPlan.user_id == user_id, WorkoutPlan.is_saved.is_(True)).order_by(WorkoutPlan.id.desc())) \
        or db.scalar(select(WorkoutPlan).where(WorkoutPlan.user_id == user_id).order_by(WorkoutPlan.id.desc()))
    if not plan:
        return []
    return sorted({WEEK.index(d["weekday"]) for d in plan.days or [] if d.get("weekday") in WEEK})


def trained_on(db: Session, user_id: int, d: date) -> bool:
    rows = db.scalars(select(WorkoutSession.started_at).where(WorkoutSession.user_id == user_id, WorkoutSession.status == "completed"))
    return any(local_date(t) == d for t in rows)


def _macros(p: float, c: float, f: float) -> dict:
    total = p * 4 + c * 4 + f * 9 or 1
    return {"protein_g": round(p), "carbs_g": round(c), "fat_g": round(f), "protein_pct": round(p * 4 / total * 100),
            "carbs_pct": round(c * 4 / total * 100), "fat_pct": round(f * 9 / total * 100)}


def apply(out: dict, profile, db: Session | None, on: date) -> dict:
    """Adjust calculated targets (`out` from fitness_service) for the day `on`."""
    plan = getattr(profile, "macro_plan", None)
    if not plan or out.get("break"):
        return out
    m = out["macros"]
    custom = plan.get("custom")
    if custom:
        out["calculated_macros"] = {k: m[k] for k in ("protein_g", "carbs_g", "fat_g")}
        out["macros"] = {**m, **_macros(custom["protein_g"], custom["carbs_g"], custom["fat_g"])}
        kcal = custom["protein_g"] * 4 + custom["carbs_g"] * 4 + custom["fat_g"] * 9
        out["calories"] = {**out["calories"], "calculated_target": out["calories"]["calorie_target"], "calorie_target": kcal,
                           "rationale": f"Your own targets: {custom['protein_g']} g protein, {custom['carbs_g']} g carbs and "
                                        f"{custom['fat_g']} g fat ({kcal:,} kcal). Calculated would be {out['calories']['calorie_target']:,} kcal."}
    pct = plan.get("rest_day_carbs_pct") or 0
    if pct and db is not None and profile.user_id:
        days = training_weekdays(db, profile.user_id)
        n = len(days)
        if 0 < n < 7:
            base = out["macros"]["carbs_g"]
            drop = min(round(base * pct / 100), max(0, base - MIN_CARBS))
            up = round(drop * (7 - n) / n)
            training = on.weekday() in days or trained_on(db, profile.user_id, on)
            carbs = base + up if training else base - drop
            mm = out["macros"]
            out["macros"] = {**mm, **_macros(mm["protein_g"], carbs, mm["fat_g"])}
            out["calories"] = {**out["calories"], "calorie_target": out["calories"]["calorie_target"] + (carbs - base) * 4}
            out["day_type"] = "training" if training else "rest"
            out["carb_cycle"] = {"training_carbs_g": base + up, "rest_carbs_g": base - drop, "average_carbs_g": base,
                                 "training_days": [WEEK[i] for i in days], "rest_day_carbs_pct": pct}
        else:
            out["carb_cycle"] = {"needs_plan": True, "rest_day_carbs_pct": pct}
    out["macro_plan"] = plan
    return out
