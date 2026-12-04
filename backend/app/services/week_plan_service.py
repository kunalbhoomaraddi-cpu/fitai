"""Weekly meal plans and meal prep.

A week is seven ordinary day plans, each built for that day's own targets (so with lower-carb rest days on,
rest days get lighter menus). Two styles:
- variety: different dishes each day; a dish isn't repeated within three days if there's another choice;
- prep: the same lunch and dinner for days 1-3 and again (different dishes) for days 4-7, so they can be cooked
  in two batches; breakfasts and snacks still vary.
The prep guide adds up what to cook in each batch. Food-safety notes follow common guidance: cooked dal, beans and
curries keep 3 to 4 days in the fridge; cooked rice is best eaten within a day, so it's cooked fresh.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DietPlan, User, WeekPlan
from app.services import fitness_service, grocery_service
from app.services import nutrition_service as ns
from app.utils.clock import local_today

STYLES = ("variety", "prep")
DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
BLOCKS = [(0, 3), (3, 7)]  # meal-prep batches: days 1-3 and days 4-7
# Things worth cooking in a batch: (label, keeps in the fridge, note)
BATCH = {
    "dal": ("Dal", True, None), "rajma": ("Rajma (boiled)", True, "Soak overnight before cooking."),
    "chickpeas": ("Chole / chickpeas (boiled)", True, "Soak overnight before cooking."), "sambar": ("Sambar", True, None),
    "chicken_breast": ("Chicken (cooked)", True, None), "quinoa": ("Quinoa (cooked)", True, None),
    "mixed_veg": ("Vegetables, chopped", True, "Chop and store in a closed box; cook on the day."),
    "sprouts": ("Sprouts", True, "Soak moong 8–10 hours, then sprout 1–2 days in a damp cloth."),
    "rice": ("Rice", False, None), "brown_rice": ("Brown rice", False, None), "roti": ("Roti dough", True, "Dough keeps 2 days in the fridge; roll rotis fresh."),
}
SAFETY = ("Cool cooked food within an hour, keep it in closed boxes in the fridge and eat it within 3 to 4 days, reheating "
          "until steaming hot. Cook rice fresh each day (it's best eaten within a day), and freeze anything you won't eat in time.")


class WeekError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def _day_targets(profile, d: date) -> dict:
    t = fitness_service.profile_targets(profile, d)
    m = t["macros"]
    return {"calorie_target": t["calories"]["calorie_target"], "protein_g": m["protein_g"], "carbs_g": m["carbs_g"],
            "fat_g": m["fat_g"], "day_type": t.get("day_type")}


def generate(db: Session, user: User, style: str = "variety", start: str = "today", meals_per_day: int = 4,
             budget: str = "medium", food_preferences: str = "", diet: str | None = None, restrictions: list[str] | None = None) -> WeekPlan:
    if style not in STYLES:
        raise WeekError(422, "Pick a style: variety or meal prep.")
    prof = user.profile
    diet = diet or prof.diet_preference
    restrictions = restrictions if restrictions is not None else prof.food_restrictions
    engine_diet = diet if diet != "custom" else "non_vegetarian"
    today = local_today()
    first = today if start == "today" else today + timedelta(days=7 - today.weekday())
    prefs = {"diet": diet if diet != "custom" else (prof.custom_diet or "custom"), "restrictions": restrictions, "budget": budget,
             "preferences": food_preferences, "meals_per_day": meals_per_day}
    week = WeekPlan(user_id=user.id, title=f"{'Meal-prep' if style == 'prep' else 'Varied'} week from {first.strftime('%d %b')}",
                    style=style, start_on=first, preferences=prefs)
    db.add(week)
    db.flush()
    recent: list[set[str]] = []
    force: dict[str, str] = {}
    seed = user.id * 1000 + first.toordinal()
    for i in range(7):
        d = first + timedelta(days=i)
        targets = _day_targets(prof, d)
        if style == "prep" and i in (0, 3):
            force = {}  # a new batch: choose new lunch and dinner dishes
        avoid = set().union(*recent[-2:]) if recent else set()
        meals = ns.generate_reference_plan({k: v for k, v in targets.items() if k != "day_type"}, engine_diet, restrictions,
                                           meals_per_day, budget, food_preferences, seed=seed + i, avoid=avoid,
                                           force=force if style == "prep" else None)
        if not meals:
            db.rollback()
            raise WeekError(422, "No meals match these dietary settings. Try relaxing a restriction.")
        if style == "prep" and not force:
            force = {m["meal_type"]: m["template_id"] for m in meals if m["meal_type"] in ("lunch", "dinner")}
        recent.append({m.get("template_id") for m in meals if m.get("template_id")})
        got = ns.plan_totals(meals)["protein_g"]
        note = (f"This day gives about {got:.0f} g of protein, short of your {targets['protein_g']} g target. Swap in a higher-protein "
                "food or add a glass of milk, curd, sprouts or a protein shake." if got < targets["protein_g"] * 0.9 else None)
        db.add(DietPlan(user_id=user.id, title=f"{DAY[d.weekday()]} {d.strftime('%d %b')} · {targets['calorie_target']} kcal",
                        plan_date=d, targets={**targets, "day_type": targets.get("day_type")}, preferences=prefs, meals=meals,
                        generated_by="reference_engine", coach_note=note, is_saved=False, week_id=week.id))
    db.commit()
    return week


def days(db: Session, week: WeekPlan) -> list[DietPlan]:
    return list(db.scalars(select(DietPlan).where(DietPlan.week_id == week.id).order_by(DietPlan.plan_date)))


def own(db: Session, user: User, wid: int) -> WeekPlan:
    w = db.get(WeekPlan, wid)
    if not w or w.user_id != user.id:
        raise WeekError(404, "Week plan not found.")
    return w


def latest(db: Session, user: User) -> WeekPlan | None:
    return db.scalar(select(WeekPlan).where(WeekPlan.user_id == user.id).order_by(WeekPlan.id.desc()))


def delete(db: Session, user: User, wid: int) -> None:
    w = own(db, user, wid)
    for p in days(db, w):
        db.delete(p)
    db.delete(w)
    db.commit()


def prep_guide(plans: list[DietPlan], today: date | None = None) -> list[dict]:
    """For each batch (days 1-3, days 4-7): what to cook or prepare ahead, in cooked amounts, and for which days."""
    out = []
    for lo, hi in BLOCKS:
        block = plans[lo:hi]
        if not block:
            continue
        need: dict[str, dict] = defaultdict(lambda: {"grams": 0.0, "days": set(), "dishes": set()})
        for p in block:
            for m in p.meals or []:
                for it in m.get("items", []):
                    k = it.get("food_key")
                    if k in BATCH:
                        need[k]["grams"] += it.get("grams", 0)
                        need[k]["days"].add(DAY[p.plan_date.weekday()])
                        need[k]["dishes"].add(m.get("name", ""))
        cook, fresh = [], []
        for k, v in need.items():
            if len(v["days"]) < 2:
                continue  # only worth batching when it's eaten on two or more days
            label, keeps, note = BATCH[k]
            row = {"key": k, "name": label, "grams": round(v["grams"] / 10) * 10, "days": [d for d in DAY if d in v["days"]],
                   "dishes": sorted(v["dishes"]), "note": note}
            (cook if keeps else fresh).append(row)
        cook.sort(key=lambda r: -r["grams"])
        first = block[0].plan_date
        cook_on = max(first - timedelta(days=1), today or first - timedelta(days=1))  # the evening before, or today if that's passed
        out.append({"cook_on": cook_on.isoformat(), "cook_day": "Today" if cook_on == today else DAY[cook_on.weekday()],
                    "covers": [DAY[p.plan_date.weekday()] for p in block], "cook": cook, "fresh": fresh})
    return out


def out(db: Session, w: WeekPlan) -> dict:
    plans = days(db, w)
    from app.routers.diet import _out as plan_out  # the same day-plan shape the diet page already uses
    all_meals = [m for p in plans for m in p.meals or []]
    kcal = [ns.plan_totals(p.meals)["calories"] for p in plans]
    return {"id": w.id, "title": w.title, "style": w.style, "start_on": w.start_on.isoformat(), "preferences": w.preferences,
            "days": [{"date": p.plan_date.isoformat(), "weekday": DAY[p.plan_date.weekday()], "day_type": (p.targets or {}).get("day_type"),
                      "plan": plan_out(p)} for p in plans],
            "average_calories": round(sum(kcal) / len(kcal)) if kcal else 0,
            "dishes": len({m.get("template_id") for m in all_meals if m.get("template_id")}),
            "prep": prep_guide(plans, local_today()), "safety": SAFETY,
            "created_at": w.created_at.isoformat() + "Z" if w.created_at else None}


def grocery(db: Session, w: WeekPlan) -> dict:
    """One shopping list for all seven days."""
    meals = [m for p in days(db, w) for m in p.meals or []]
    return {"week_id": w.id, "title": w.title, **grocery_service.grocery_list(meals, 1), "days": 7}
